# Illustration prompts

Twenty-two illustrations, one per file in `public/art/`. Generate each once, save it under the
exact file name, and run `npm run art:report` to confirm the cards pick it up. Until a file is
present, the cards use the drawn fallback in `public/art/fallback/` with the same name.

Settings: Higgsfield, model `gpt_image_2_6`, aspect 1:1, 1k or 2k, quality medium, opaque
background, PNG. The source must be black ink on white, at least 1024 x 1024. The site tints each
file to the card's colours at build time, so the art always matches the palette.

Shared style suffix, added to every prompt:

> Bold risograph halftone poster illustration, single colour black ink on a pure white background, coarse halftone dot shading, slightly rough print edges, strong readable silhouette, simple shapes, centred composition with generous empty margin around it, no text, no letters, no numbers, no logos, no watermark, no gradients, no colour, faceless.

| file | subject (followed by the style suffix) |
|---|---|
| `lift.png` | An athlete mid deadlift with a loaded barbell, side view, bent over the bar, seen from the knees up to the head. |
| `barbell.png` | A close up of a barbell with four heavy round plates on each side, three quarter view. |
| `run.png` | A runner at full stride, side view, one foot off the ground. |
| `ride.png` | A road cyclist leaning into a fast corner, side view. |
| `swim.png` | A swimmer mid freestyle stroke with one arm out of the water and splash shapes. |
| `mind.png` | A person in a balanced yoga tree pose on a mat, front view. |
| `combat.png` | Two gloved fists in a boxing stance, one raised guard and one jab. |
| `racket.png` | Two crossed tennis rackets with strung heads and a ball between them. |
| `ball.png` | A basketball, a soccer ball and an American football arranged in a bold cluster. |
| `conditioning.png` | A kettlebell with a jump rope looped around it. |
| `other.png` | An abstract burst of energy, radiating bars and half circles, no figure. |
| `energy.png` | Bold concentric arcs and lightning-shaped bars rising from the bottom, no figure. |
| `sleep.png` | A crescent moon above a person asleep on their side under a blanket. |
| `recovery.png` | A rising sun over rolling wave lines, no figure. |
| `pulse.png` | A heart shape with a sharp heartbeat line running through it, no figure. |
| `trail.png` | A winding trail seen from above, switching back across simple hills, no figure. |
| `climb.png` | A sharp mountain peak with a single switchback path up the face, no figure. |
| `steps.png` | A trail of footprints rising up a simple staircase, no figure. |
| `nights.png` | A crescent moon over stacked horizontal bands, no figure. |
| `need.png` | A round twin-bell alarm clock resting on a plump pillow, no figure. |
| `vitals.png` | A small thermometer beside a rising wave line, no figure. |
| `heart.png` | A heart shape inside a circular gauge, no figure. |

Nothing about any person goes into these prompts, and no image is generated at runtime.
