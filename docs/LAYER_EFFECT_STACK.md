# Effect stack v1

Each record holds a UUID, type (also the localized name key), integer amount, enabled state, revision and version. Array order determines execution, from top to bottom. The schema accepts up to 32 entries per stack and validates distinct IDs. Each point effect has zero padding. Image effects operate in source coordinates. Group effects operate on the composited device block.

For a channel x, set k = amount / 100. Round each stage to the nearest byte and clamp to 0…255. Keep alpha unchanged.

| Effect     | Amount              | Function                               |
| ---------- | ------------------- | -------------------------------------- |
| Brightness | −100…100, default 0 | x + 255k                               |
| Contrast   | −100…100, default 0 | 127.5 + (x − 127.5)(1 + k)             |
| Grayscale  | 0…100, default 100  | x + k(0.2126R + 0.7152G + 0.0722B − x) |
| Invert     | 0…100, default 100  | x + k(255 − 2x)                        |

Zero and disabled entries are neutral. Consecutive channel curves use a fused lookup table. Grayscale separates tables. Bypass only affects the view. Disable all and Clear are recorded edits. Layer effects can be reordered with handles or arrows. Canvas premultiplication may round translucent color values. These display-space operations do not implement ICC or linear-light adjustments.

The CPU path uses strips up to 1,048,576 pixels. A changed active stack regenerates its source result, including unchanged stages. Fine-grained stage caching and asynchronous large-image filtering remain future work.
