# CLI reference (`scripts/image_gen.js`)

This file documents the bundled CLI mode. Use it for image generation/editing through `scripts/image_gen.js` and for API/model controls, including native transparent backgrounds.

`generate-batch` is a CLI subcommand. It is not a top-level mode of the skill.
The word `batch` in a user request does not always require `generate-batch`.

## What this CLI does
- `generate`: generate a new image from a prompt
- `edit`: edit one or more existing images
- `generate-batch`: run many generation jobs from a JSONL file

Real API calls require **network access** + Azure OpenAI environment variables. `--dry-run` does not.

## Quick start (works from any repo)
Set a stable path to the skill CLI (default `CODEX_HOME` is `~/.codex`):

```
export CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
export IMAGE_GEN="$CODEX_HOME/skills/.system/imagegen/scripts/image_gen.js"
```

Install dependencies into that environment with its package manager. In this repo, run `npm install`.

## Quick start

Dry-run (no API call; no network required):

```bash
node "$IMAGE_GEN" generate \
  --prompt "Test" \
  --out output/imagegen/test.png \
  --dry-run
```

Notes:
- One-off dry-runs print the API payload and the computed output path(s).
- Repo-local finals should live under `output/imagegen/`.

Generate (requires Azure OpenAI credentials + network):

```bash
node "$IMAGE_GEN" generate \
  --model "$IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT" \
  --prompt "A cozy alpine cabin at dawn" \
  --size 1024x1024 \
  --out output/imagegen/alpine-cabin.png
```

Edit:

```bash
node "$IMAGE_GEN" edit \
  --image input.png \
  --prompt "Replace only the background with a warm sunset" \
  --out output/imagegen/sunset-edit.png
```

## Guardrails
- Use the bundled CLI directly (`node "$IMAGE_GEN" ...`) after activating the correct environment.
- Do **not** create one-off runners (for example `gen_images.py`) unless the user explicitly asks for a custom wrapper.
- **Never modify** `scripts/image_gen.js`. If something is missing, ask the user before doing anything else.
- Do not silently switch to a different model or deployment than the default; ask first unless the user already explicitly requested that model.

## Defaults
- Model: `gpt-image-2.6-flare`
- In Azure OpenAI, `--model` is the image deployment name. It defaults to `IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT` when set, otherwise `gpt-image-2.6-flare`.
- Model-specific validation (flexible sizes, `xhigh`/`max` quality, the `gpt-image-2` transparency and `input_fidelity` checks) matches the exact deployment names `gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`, `gpt-image-2.5-flare`, `gpt-image-2.5-sunburst`, and `gpt-image-2`. Any other `gpt-image-*` deployment name is validated with the older fixed sizes and `low|medium|high|auto` quality.
- Supported model family for this CLI: GPT Image models (`gpt-image-*`)
- Size: `auto`
- Quality: `medium`
- Complexity: unspecified unless `--complexity` is set; the API then uses `high` for GPT Image 2.6
- Output format: `png`
- Default one-off output path: `output/imagegen/output.png`
- Background: unspecified unless `--background` is set

## gpt-image-2.6-flare size and model guidance

`gpt-image-2.6-flare` is the default model for new CLI work. Use `gpt-image-2.6-sunburst` when fine detail or editing precision matters most; ask first unless the user requested it. To keep using GPT Image 2.5, pass `--model gpt-image-2.5-flare` or set `IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT`.

- Use `--quality low` for fast drafts, thumbnails, and quick iterations.
- For final assets, compare higher quality settings (`--quality high`, `--quality xhigh`, `--quality max`) to balance detail, latency, and cost. `xhigh` and `max` are accepted only for the GPT Image 2.6 and 2.5 Flare and Sunburst models.
- At `low` and `medium` quality, GPT Image 2.6 uses more output tokens per image than 2.5; see the cost table in [image-api.md](image-api.md).
- Use `--size 1024x1024` for quick square drafts.
- If the user asks for 4K-style output, use `--size 3840x2160` for landscape or `--size 2160x3840` for portrait.
- OpenAI documents `--input-fidelity` as a legacy control and says to omit it for GPT Image 2 and later; omit it unless the user asks. The CLI rejects it for `gpt-image-2`; that model always uses high fidelity for image inputs.
- For transparent output, use `--background transparent --output-format png`. Do not use `--background transparent` with `gpt-image-2`; OpenAI lists its transparency support as preview only and the CLI rejects it.

Popular sizes:
- `1024x1024`
- `1536x1024`
- `1024x1536`
- `2048x2048`
- `2048x1152`
- `3840x2160`
- `2160x3840`
- `auto`

Size constraints for the GPT Image 2.6 and 2.5 Flare and Sunburst models and `gpt-image-2`:
- max edge `<= 3840px`
- both edges multiples of `16px`
- long edge to short edge ratio `<= 3:1`
- total pixels between `655,360` and `8,294,400`
- resolutions above `2560x1440` are documented as experimental for GPT Image 2.5
- the constraints apply only when you specify a size; `size=auto` may return dimensions outside them

Fast draft:

```bash
node "$IMAGE_GEN" generate \
  --prompt "A product thumbnail of a matte ceramic mug on a stone surface" \
  --quality low \
  --size 1024x1024 \
  --out output/imagegen/mug-draft.png
```

Final 2K landscape:

```bash
node "$IMAGE_GEN" generate \
  --prompt "A polished landing-page hero image of a matte ceramic mug on a stone surface" \
  --quality high \
  --size 2048x1152 \
  --out output/imagegen/mug-hero.png
```

4K landscape:

```bash
node "$IMAGE_GEN" generate \
  --prompt "A detailed architectural visualization at golden hour" \
  --size 3840x2160 \
  --quality high \
  --out output/imagegen/architecture-4k.png
```

Transparent request (default path):

```bash
node "$IMAGE_GEN" generate \
  --prompt "A ceramic coffee mug as an isolated object on a fully transparent background; no backdrop, no shadow" \
  --background transparent \
  --output-format png \
  --out output/imagegen/product-cutout.png
```

Keep the prompt focused on an isolated subject. Prompt instructions take priority over `background=transparent`, so a prompt that describes a backdrop, scene, or background color may produce that background instead of transparency. Use PNG: Azure OpenAI does not support WEBP output, and the CLI accepts only `png`, `jpeg`, or `jpg`. If the deployment does not support transparency or the output fails alpha validation, use the chroma-key fallback in `SKILL.md`.

## Quality, complexity, input fidelity, and masks
These are explicit CLI controls.

- `--quality` works for `generate`, `edit`, and `generate-batch`: `low|medium|high|auto`, plus `xhigh|max` for the GPT Image 2.6 and 2.5 Flare and Sunburst models
- `--complexity low|medium|high` works for `generate`, `edit`, and `generate-batch`, only with `gpt-image-2.6-flare` and `gpt-image-2.6-sunburst`. It controls planning before rendering, separately from `--quality`. Use `low` for focused edits; use `medium` or `high` for dense text, complex layouts, and scenes with many constraints.
- `--input-fidelity` is **edit-only** and validated as `low|high`; it is not supported for `gpt-image-2`
- `--mask` is **edit-only**

Example:

```bash
node "$IMAGE_GEN" edit \
  --model "$IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT" \
  --image input.png \
  --prompt "Change only the background" \
  --quality high \
  --input-fidelity high \
  --out output/imagegen/background-edit.png
```

Mask notes:
- `edit` accepts PNG, JPEG, and WebP input images. The format is determined by file extension (`.png`, `.jpg`, `.jpeg`, `.webp`); other extensions fail before the API is called.
- For multi-image edits, pass repeated `--image` flags. Their order is meaningful, so describe each image by index and role in the prompt.
- The CLI accepts a single `--mask`.
- Image and mask must be the same size and format and each under 50MB.
- Masks must include an alpha channel.
- If multiple input images are provided, the mask applies to the first image.
- Masking is prompt-guided; do not promise exact pixel-perfect mask boundaries.
- Use a PNG mask when possible; the script treats mask handling as best-effort and does not perform full preflight validation beyond file checks/warnings.
- In the edit prompt, repeat invariants (`change only the background; keep the subject unchanged`) to reduce drift.

## Output handling
- Use `tmp/imagegen/` for temporary JSONL inputs or scratch files.
- Use `output/imagegen/` for final outputs.
- Reruns fail if a target file already exists unless you pass `--force`.
- `--out-dir` changes one-off naming to `image_1.<ext>`, `image_2.<ext>`, and so on.
- Downscaled copies use the default suffix `-web` unless you override it.

## Azure OpenAI environment

Set these before live CLI calls:

```bash
export IMAGEGEN_AZURE_OPENAI_ENDPOINT="https://<resource-name>.openai.azure.com"
export IMAGEGEN_AZURE_OPENAI_API_KEY="<key>"
export IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT="${IMAGEGEN_AZURE_OPENAI_IMAGE_DEPLOYMENT:-gpt-image-2.6-flare}"
# Optional; defaults to 2025-04-01-preview.
export IMAGEGEN_AZURE_OPENAI_API_VERSION="2025-04-01-preview"
```

The CLI also accepts `OPENAI_API_VERSION` for compatibility when `IMAGEGEN_AZURE_OPENAI_API_VERSION` is not set.

## Common recipes

Generate with augmentation fields:

```bash
node "$IMAGE_GEN" generate \
  --prompt "A minimal hero image of a ceramic coffee mug" \
  --use-case "product-mockup" \
  --style "clean product photography" \
  --composition "wide product shot with usable negative space for page copy" \
  --constraints "no logos, no text" \
  --out output/imagegen/mug-hero.png
```

Generate + also write a downscaled copy for fast web loading:

```bash
node "$IMAGE_GEN" generate \
  --prompt "A cozy alpine cabin at dawn" \
  --size 1024x1024 \
  --downscale-max-dim 1024 \
  --out output/imagegen/alpine-cabin.png
```

Generate multiple prompts concurrently (async batch):

```bash
mkdir -p tmp/imagegen output/imagegen/batch
cat > tmp/imagegen/prompts.jsonl << 'EOF'
{"prompt":"Cavernous hangar interior with a compact shuttle parked near the center","use_case":"stylized-concept","composition":"wide-angle, low-angle","lighting":"volumetric light rays through drifting fog","constraints":"no logos or trademarks; no watermark","size":"1536x1024"}
{"prompt":"Gray wolf in profile in a snowy forest","use_case":"photorealistic-natural","composition":"eye-level","constraints":"no logos or trademarks; no watermark","size":"1024x1024"}
EOF

node "$IMAGE_GEN" generate-batch \
  --input tmp/imagegen/prompts.jsonl \
  --out-dir output/imagegen/batch \
  --concurrency 5

rm -f tmp/imagegen/prompts.jsonl
```

Notes:
- `generate-batch` requires `--out-dir`.
- generate-batch requires --out-dir.
- Use `--concurrency` to control parallelism (default `5`).
- Per-job overrides are supported in JSONL (for example `size`, `quality`, `complexity`, `background`, `output_format`, `output_compression`, `moderation`, `n`, `model`, `out`, and prompt-augmentation fields).
- `--n` generates multiple variants for a single prompt; `generate-batch` is for many different prompts.
- In batch mode, per-job `out` is treated as a filename under `--out-dir`.
- For many requested deliverable assets, provide one prompt/job per distinct asset and use semantic filenames when possible.

## CLI notes
- Supported sizes depend on the model. The GPT Image 2.6 and 2.5 Flare and Sunburst models and `gpt-image-2` support flexible constrained sizes; older GPT Image models support `1024x1024`, `1536x1024`, `1024x1536`, or `auto`.
- Transparent CLI outputs need `--background transparent --output-format png` on Azure OpenAI. The CLI rejects `--background transparent` with `gpt-image-2`.
- `--prompt-file`, `--output-compression`, `--moderation`, `--max-attempts`, `--fail-fast`, `--force`, and `--no-augment` are supported.
- This CLI is intended for GPT Image models. Do not assume older non-GPT image-model behavior applies here.

## See also
- API parameter quick reference for CLI mode: `references/image-api.md`
- Prompt examples shared across both top-level modes: `references/sample-prompts.md`
- Network/sandbox notes for CLI mode: `references/codex-network.md`
- Transparent image workflow and chroma-key fallback: `SKILL.md` and `$CODEX_HOME/skills/.system/imagegen/scripts/remove_chroma_key.js`
