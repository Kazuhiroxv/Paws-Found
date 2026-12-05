/**
 * In-browser pet detection (V2, 29 Nov 2026): is there a dog, a cat or a bird
 * in this photo, and where?
 *
 * Runs on the person's own device with Google's MediaPipe object detector
 * (EfficientDet-Lite0, int8, 4.6 MB, trained on COCO). The photo is never sent
 * anywhere for this; the model and its WebAssembly runtime are served by this
 * site and downloaded only when someone reaches the photo step.
 *
 * It only suggests. A result fills nothing by itself: the photo step shows
 * what was seen and the person decides. If the detector cannot load (an old
 * browser, a blocked download), `detectPets` throws and the step carries on
 * exactly as it did before the detector existed.
 */
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'

/** The COCO labels this site has a species for. */
const SPECIES_OF = { dog: 'dog', cat: 'cat', bird: 'bird' }

let detectorPromise = null

// The best box found in each file, as fractions, so the upload can send it
// (the server crops to it before comparing photos; migration 020).
const boxes = new WeakMap()

/** "x,y,width,height" as fractions of the photo, for the best pet seen in it; or null. */
export function petBoxOf(file) {
  return (file && boxes.get(file)) ?? null
}

/** One detector per page load, created on first use. */
function loadDetector() {
  detectorPromise ??= import('@mediapipe/tasks-vision')
    .then(({ ObjectDetector }) =>
      ObjectDetector.createFromOptions(
        { wasmLoaderPath, wasmBinaryPath },
        {
          baseOptions: { modelAssetPath: `${import.meta.env.BASE_URL}models/efficientdet_lite0.tflite`, delegate: 'CPU' },
          runningMode: 'IMAGE',
          scoreThreshold: 0.35,
          maxResults: 5,
          categoryAllowlist: Object.keys(SPECIES_OF),
        },
      ),
    )
    .catch((error) => {
      detectorPromise = null // A later photo may try again.
      throw error
    })
  return detectorPromise
}

/**
 * The animals seen in an image file, most confident first.
 *
 * @param {File|Blob} file
 * @returns {Promise<{width: number, height: number, pets: {species: string, score: number,
 *   box: {x: number, y: number, width: number, height: number}}[]}>}
 *   Boxes in the image's own pixels.
 */
export async function detectPets(file) {
  const [detector, bitmap] = await Promise.all([loadDetector(), createImageBitmap(file)])
  try {
    const { detections } = detector.detect(bitmap)
    const pets = detections
      .map((detection) => {
        const best = detection.categories[0]
        const box = detection.boundingBox
        return {
          species: SPECIES_OF[best?.categoryName],
          score: best?.score ?? 0,
          box: { x: box.originX, y: box.originY, width: box.width, height: box.height },
        }
      })
      .filter((pet) => pet.species)
      .toSorted((a, b) => b.score - a.score)
    const best = pets[0]?.box
    if (best) {
      boxes.set(file, [best.x / bitmap.width, best.y / bitmap.height, best.width / bitmap.width, best.height / bitmap.height]
        .map((value) => Math.min(1, Math.max(0, value)).toFixed(4)).join(','))
    }
    return { width: bitmap.width, height: bitmap.height, pets }
  } finally {
    bitmap.close()
  }
}
