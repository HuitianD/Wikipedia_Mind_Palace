// Claude draws one object out of simple shapes, for a detail no object in the kit fits.
// Runs on the server only. The answer is data (js/drawn.js describes it), never code.
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { SHAPES, FINISHES, checkDrawing, drawnId } from '../js/drawn.js';
import { MODEL, InputError } from './palace-ai.js';

const Drawing = z.object({
  icon: z.string(),
  desc: z.string(),
  parts: z.array(z.object({
    shape: z.enum(SHAPES),
    size: z.array(z.number()),
    points: z.array(z.array(z.number())),
    at: z.array(z.number()),
    turn: z.array(z.number()),
    color: z.string(),
    finish: z.enum(FINISHES),
    mirror: z.boolean(),
    around: z.number().int(),
  })),
});

const SYSTEM = `You model small 3D objects for a memory palace: a warm, dim library where each object stands on the floor and reminds a reader of one detail in an article. The style is a tidy low-poly toy: clear silhouette, solid colours, a few telling details. A reader sees the object for a second, from the front and slightly above, about 150 pixels tall, and must know what it is without a label. Recognisability is everything, so exaggerate the features that make the thing what it is and get its proportions right.

Coordinates: x to the right, y up, z towards the reader. The object faces the reader (+z); show animals and vehicles from their most recognisable side, usually turned so that their length runs along x. The object stands on y = 0, centred on x = 0 and z = 0, about 1.4 tall or 1.4 wide, whichever is larger. If a thing is small or would float, let it rest on something plain and low, such as a stand, a rock or a patch of water.

The object is a list of parts. Every part has:
- shape, with size and points:
  - "box": size [width, height, depth]
  - "ball": size [width, height, depth], the full diameters, so it can be an egg or a disc
  - "cylinder": size [top radius, bottom radius, height], standing along y; top radius 0 makes a cone
  - "ring": size [ring radius, thickness radius, degrees of arc], lying in the x-y plane like a wheel seen from the front; 360 is closed
  - "tube": a smooth bent rod through points [[x,y,z], ...]; size [radius at the first point, radius at the last point]. Use it for arms, tails, horns, branches, ropes, handles, flames
  - "lathe": an outline [[radius, y], ...] from bottom to top, spun around y. Use it for vases, bells, domes, bodies with a profile; size []
  - "plate": a flat outline [[x, y], ...] in the x-y plane; size [thickness along z]. Use it for wings, fins, leaves, sails, ears, flags, maps
  points is [] for the other shapes.
- at [x, y, z]: where the centre goes. For tube, lathe and plate it moves the points, so usually [0,0,0].
- turn [x, y, z]: rotation in degrees about the part's own centre (for plates, tubes and lathes about their origin). A cylinder turned [0,0,90] lies along x; turned [90,0,0] it points at the reader.
- color "#rrggbb", and finish: matte, shiny, metal, glass (see-through) or glow (gives light; sparingly).
- mirror: true adds a copy flipped from left to right (x becomes -x). Good for eyes, legs, wings.
- around: number of copies spread evenly around the vertical axis, for example 8 for an octopus's arms; 1 means just the part itself.

Use 10 to 30 parts. Parts must touch or overlap so that nothing hangs loose. Make neighbouring parts differ in colour or lightness so that they read apart, and avoid very dark colours: the room is dim. Never put parts in exactly the same plane. There is no lettering: do not try to write words or numbers. Do not portray a real person; show a thing that belongs to them instead.

Also give:
- icon: one emoji closest to the object.
- desc: up to 12 words on what the object can stand for in any article, for example "sea animals, intelligence, flexibility, deep sea". It is used to find the object again for other articles, so do not mention this one.

Before you answer, picture the object from the front: check that each part is where you mean it to be, that limbs reach the body and that feet reach the floor.`;

const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export function readDrawInput(body) {
  const input = { title: clean(body?.title, 300), name: clean(body?.name, 40), look: clean(body?.look, 400), detail: clean(body?.detail, 300) };
  if (!input.name || drawnId(input.name) === 'drawn-') throw new InputError('Expected { name, look }.');
  return input;
}

/** Returns { object, usage }. Throws when Claude declines or the drawing is not usable. */
export async function drawWithClaude({ title, name, look, detail }, client = new Anthropic()) {
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    // low effort draws as recognisably as medium here, in half the time and at half the price
    output_config: { format: betaZodOutputFormat(Drawing), effort: 'low' },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Object: ${name}\nLook: ${look || name}\nIt is for the article "${title}" and stands for: ${detail || name}` }],
  }, { timeout: 100_000, maxRetries: 1 });
  if (response.stop_reason === 'refusal') throw new Error('Claude declined this drawing.');
  if (response.stop_reason === 'max_tokens') throw new Error('Claude ran out of output tokens.');
  const object = response.parsed_output && checkDrawing({ ...response.parsed_output, name, id: drawnId(name) });
  if (!object) throw new Error(`The drawing of "${name}" was not usable.`);
  return { object, usage: { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens } };
}
