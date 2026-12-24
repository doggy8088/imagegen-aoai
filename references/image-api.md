# Image API quick reference

This file documents the CLI/API/model controls used by `scripts/image_gen.js`, including native transparent backgrounds.

These parameters describe the Image API and bundled CLI surface.

## Scope
- This CLI is intended for GPT Image models (`gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`, `gpt-image-2.5-flare`, `gpt-image-2.5-sunburst`, `gpt-image-2`, `gpt-image-1.5`, `gpt-image-1`, and `gpt-image-1-mini`).
- GitHub Copilot CLI does not provide built-in image-generation or image-viewing tools; use the bundled CLI for image generation and editing.

## Model summary

| Model | Quality | Input fidelity | Resolutions | Recommended use |
| --- | --- | --- | --- | --- |
| `gpt-image-2.6-flare` | `low`, `medium`, `high`, `xhigh`, `max`, `auto` | Legacy control; omit | `auto` or flexible sizes that satisfy the constraints below | Default for new CLI/API workflows: fast iteration and everyday image generation; supports transparent backgrounds |
| `gpt-image-2.6-sunburst` | `low`, `medium`, `high`, `xhigh`, `max`, `auto` | Legacy control; omit | `auto` or flexible sizes that satisfy the constraints below | Fine detail and edits where precision matters most; supports transparent backgrounds |
| `gpt-image-2.5-flare` | `low`, `medium`, `high`, `xhigh`, `max`, `auto` | Legacy control; omit | `auto` or flexible sizes that satisfy the constraints below | Previous default; uses fewer output tokens at `low` and `medium` quality; supports transparent backgrounds |
| `gpt-image-2.5-sunburst` | `low`, `medium`, `high`, `xhigh`, `max`, `auto` | Legacy control; omit | `auto` or flexible sizes that satisfy the constraints below | Previous high-precision option; supports transparent backgrounds |
| `gpt-image-2` | `low`, `medium`, `high`, `auto` | Always high fidelity for image inputs; do not set `input_fidelity` | `auto` or flexible sizes that satisfy the constraints below | Earlier model; transparent backgrounds are preview only and rejected by this CLI |
| `gpt-image-1.5` | `low`, `medium`, `high`, `auto` | `low`, `high` | `1024x1024`, `1024x1536`, `1536x1024`, `auto` | Backward-compatible workflows |
| `gpt-image-1` | `low`, `medium`, `high`, `auto` | `low`, `high` | `1024x1024`, `1024x1536`, `1536x1024`, `auto` | Legacy compatibility |
| `gpt-image-1-mini` | `low`, `medium`, `high`, `auto` | `low`, `high` | `1024x1024`, `1024x1536`, `1536x1024`, `auto` | Cost-sensitive draft batches and lower-stakes previews |

Sources: the GPT Image 2.6 values come from the OpenAI Image API reference and image generation guide (checked 2026-12-25). Microsoft Learn did not list GPT Image 2.6 at that time, so Azure behavior can differ by deployment.

## Output tokens and estimated cost

Each cell is output tokens / estimated image output cost in USD per image, from the OpenAI image generation guide (checked 2026-12-25). Input tokens are not included; Azure pricing can differ.

| Quality | 2.6 at `1024x1024` | 2.5 at `1024x1024` | 2.6 at `1536x1024` | 2.5 at `1536x1024` |
| --- | --- | --- | --- | --- |
| `low` | 824 / 0.025 | 196 / 0.006 | 664 / 0.020 | 158 / 0.005 |
| `medium` | 1,449 / 0.043 | 439 / 0.013 | 1,132 / 0.034 | 343 / 0.010 |
| `high` | 1,756 / 0.053 | 1,756 / 0.053 | 1,372 / 0.041 | 1,372 / 0.041 |
| `xhigh` | 3,122 / 0.094 | 3,122 / 0.094 | 2,459 / 0.074 | 2,459 / 0.074 |
| `max` | 7,024 / 0.211 | 7,024 / 0.211 | 5,488 / 0.165 | 5,488 / 0.165 |

## Flexible sizes

The GPT Image 2.6 and 2.5 Flare and Sunburst models and `gpt-image-2` accept `auto` or any `WIDTHxHEIGHT` size that satisfies all constraints:

- Maximum edge length must be less than or equal to `3840px`.
- Both edges must be multiples of `16px`.
- Long edge to short edge ratio must not exceed `3:1`.
- Total pixels must be at least `655,360` and no more than `8,294,400`.
- Resolutions above `2560x1440` are documented as experimental for GPT Image 2.5.
- The constraints apply only when you specify a size. With `size=auto`, the returned dimensions might not satisfy them.

Popular sizes:

| Label | Size | Notes |
| --- | --- | --- |
| Square | `1024x1024` | Typical fast default |
| Landscape | `1536x1024` | Standard landscape |
| Portrait | `1024x1536` | Standard portrait |
| 2K square | `2048x2048` | Larger square output |
| 2K landscape | `2048x1152` | Widescreen output |
| 4K landscape | `3840x2160` | Widescreen 4K output |
| 4K portrait | `2160x3840` | Vertical 4K output |
| Auto | `auto` | Default size |

For 4K-style output, use `3840x2160` or `2160x3840`.

## Azure OpenAI setup
- Client: `AzureOpenAI(...)` / `AsyncAzureOpenAI(...)` from the `openai` Python package.
- Required environment: `IMAGEGEN_AZURE_OPENAI_ENDPOINT` and `IMAGEGEN_AZURE_OPENAI_API_KEY`.
- Optional environment: `IMAGEGEN_AZURE_OPENAI_API_VERSION` (defaults to `2025-04-01-preview`) and `IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT` (defaults to `gpt-image-2.6-flare`).
- `scripts/image_gen.py` reads the same variables and falls back to the names without the `IMAGEGEN_` prefix.
- In Azure OpenAI, the `model` parameter is the image deployment name. It can be supplied with `--model` or defaulted from `IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT`, falling back to `gpt-image-2.6-flare`.

## Endpoints
- Generate: `POST /openai/deployments/{deployment}/images/generations?api-version=...` (`client.images.generate(...)`)
- Edit: `POST /openai/deployments/{deployment}/images/edits?api-version=...` (`client.images.edit(...)`)

## Core parameters for GPT Image models
- `prompt`: text prompt
- `model`: Azure OpenAI image deployment name
- `n`: number of images (1-10)
- `size`: `auto` by default; flexible `WIDTHxHEIGHT` sizes are allowed for the GPT Image 2.6 and 2.5 Flare and Sunburst models and `gpt-image-2`; older GPT Image models use `1024x1024`, `1536x1024`, `1024x1536`, or `auto`
- `quality`: `low`, `medium`, `high`, or `auto`; the GPT Image 2.6 and 2.5 Flare and Sunburst models also support `xhigh` and `max`
- `complexity`: `low`, `medium`, or `high`; computation spent planning the image, independent of `quality`. Only `gpt-image-2.6-flare` and `gpt-image-2.6-sunburst` support it, and the CLI rejects it for other models. When omitted, the API uses `high`. OpenAI recommends `low` for most editing tasks and `medium` or `high` for scenes with many elements or constraints. There is no separate fee.
- `background`: output transparency behavior (`transparent`, `opaque`, or `auto`) for generated output; this is not the same thing as the prompt's visual scene/backdrop
- `output_format`: `png` (default) or `jpeg`. Azure OpenAI supports only PNG and JPEG, so the CLI rejects `webp`.
- `output_compression`: 0-100 (jpeg only)
- `moderation`: `auto` (default) or `low`

## Edit-specific parameters
- `image`: one or more input images. For GPT Image models, you can provide up to 16 images.
- `mask`: optional mask image
- `input_fidelity`: `low` or `high` only for models that support it; the CLI rejects it for `gpt-image-2`. OpenAI documents `input_fidelity` as a legacy control and says to omit it for GPT Image 2 and later.

Model-specific note for `input_fidelity`:
- `gpt-image-2` always uses high fidelity for image inputs and does not support setting `input_fidelity`.
- `gpt-image-1` and `gpt-image-1-mini` preserve all input images, but the first image gets richer textures and finer details.
- `gpt-image-1.5` preserves the first 5 input images with higher fidelity.

## Transparent backgrounds

The GPT Image 2.6 and 2.5 Flare and Sunburst models support `background=transparent`. On Azure OpenAI, set `background=transparent` and `output_format=png`. For `gpt-image-2`, OpenAI lists transparent backgrounds as preview only, so this CLI rejects `background=transparent` for that model.

Prompt instructions take priority over `background=transparent`. If the prompt describes a backdrop, scene, color, or other background, the model may generate that background instead of transparency. Keep the prompt focused on an isolated subject and explicitly request a transparent background.

If the selected deployment does not support transparency or the output fails alpha validation, use the chroma-key fallback: generate on a flat chroma-key background, then extract alpha locally with `node "${CODEX_HOME:-$HOME/.codex}/skills/.system/imagegen/scripts/remove_chroma_key.js"`.

## Output
- `data[]` list with `b64_json` per image
- The bundled `scripts/image_gen.js` CLI decodes `b64_json` and writes output files for you.

## Limits and notes
- Input images and masks must be under 50MB.
- Use the edits endpoint when the user requests changes to an existing image.
- Masking is prompt-guided; exact shapes are not guaranteed.
- Large sizes and high quality increase latency and cost.
- Use `quality=low` for fast drafts, thumbnails, and quick iterations. Use `medium` or higher (`high`, and `xhigh` or `max` on the 2.6 and 2.5 models) for final assets, dense text, diagrams, identity-sensitive edits, or high-resolution outputs.
- High `input_fidelity` can materially increase input token usage on models that support it.
- If a request fails because a specific option is unsupported by the selected Azure OpenAI image deployment, retry manually without that option only when the option is not required by the user. If transparent output is required, do not silently drop `background=transparent`; use the chroma-key fallback or ask before switching deployments.

## Important boundary
- `quality`, `input_fidelity`, explicit masks, `background`, `output_format`, and related parameters are CLI execution controls.
