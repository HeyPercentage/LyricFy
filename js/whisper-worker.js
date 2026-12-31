// Runs Whisper speech recognition in the background so the page stays smooth.
// The model downloads once from Hugging Face and the browser keeps it for next time.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.2';

env.allowLocalModels = false;

let asr = null, loadedModel = '', device = '';
const post = m => self.postMessage(m);

async function hasGpu() {
  try { return !!(self.navigator && navigator.gpu && await navigator.gpu.requestAdapter()); }
  catch (e) { return false; }
}

async function load(model) {
  if (asr && loadedModel === model) return;
  asr = null;
  const progress_callback = p => {
    if (p.status === 'progress' || p.status === 'done')
      post({ type: 'download', file: p.file, loaded: p.loaded || 0, total: p.total || 0, done: p.status === 'done' });
  };
  // Graphics card first (much faster), then the processor as a fallback.
  const tries = (await hasGpu())
    ? [['webgpu', { encoder_model: 'fp32', decoder_model_merged: 'q4' }], ['wasm', 'q8']]
    : [['wasm', 'q8']];
  let lastErr;
  for (const [dev, dtype] of tries) {
    try {
      post({ type: 'status', text: dev === 'webgpu' ? 'Loading the model on your graphics card…' : 'Loading the model…' });
      asr = await pipeline('automatic-speech-recognition', model, { device: dev, dtype, progress_callback });
      device = dev; loadedModel = model;
      return;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

self.onmessage = async ({ data }) => {
  const { id, model, audio, language } = data;
  try {
    await load(model);
    const opts = { return_timestamps: 'word' };
    if (language && !model.includes('.en')) { opts.language = language; opts.task = 'transcribe'; }
    const out = await asr(audio, opts);
    post({
      type: 'result', id, device,
      chunks: (out.chunks || []).map(c => ({ text: c.text, start: c.timestamp[0], end: c.timestamp[1] }))
    });
  } catch (e) {
    post({ type: 'error', id, message: (e && e.message) || String(e) });
  }
};
