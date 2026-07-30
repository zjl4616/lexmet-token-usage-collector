# Third-Party Notices

## @streamparser/json

- Version: `0.0.22`
- Author: Juanjo Diaz
- Repository: <https://github.com/juanjoDiaz/streamparser-json>
- License: MIT

The bundled collector in `release/` contains code from `@streamparser/json`.
That component remains available under the MIT License.

## esbuild

- Version: `0.28.1`
- Repository: <https://github.com/evanw/esbuild>
- License: MIT

esbuild is a development dependency used to create the bundled release file.

## model-price-repo and LiteLLM pricing data

- model-price-repo: <https://github.com/Wei-Shaw/model-price-repo>
- LiteLLM: <https://github.com/BerriAI/litellm>
- License: MIT

The bundled catalog contains normalized public model pricing metadata derived
from model-price-repo and LiteLLM. The collector does not connect to either
project at runtime.

## Vibe Usage

- Version reviewed: `0.10.4`
- Repository: <https://github.com/vibe-cafe/vibe-usage>
- License: MIT

The Codex physical-rollout selection and replay-boundary implementation was
informed by Vibe Usage's open-source Codex parser. LexMet keeps its own
privacy projection, event schema, pricing, upload protocol and tests.
