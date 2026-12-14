# Project Rules

## Audio Asset Optimization
Whenever importing external audio files (WAV, FLAC, AIFF, high-bitrate MP3, etc.) into this project:
1. **Always optimize and convert** them with `ffmpeg` into `public/sounds/` as lightweight web-compatible **MP3** (`libmp3lame`, mono `-ac 1` for SFX, `-ar 22050` or source sample rate up to 44100 Hz, `-b:a 64k` for mono SFX / `96k–128k` for stereo/music) rather than committing raw uncompressed WAV files.
2. **Clean and normalize loudness** before encoding:
   - Apply a gentle high-pass filter (`highpass=f=35` or `f=40`) to remove DC offset/rumble and `alimiter=limit=0.95` to avoid clipping.
   - Trim dead leading/trailing silence on one-shot SFX (`silenceremove`) so keypresses and triggers sound snappy.
   - For multi-part `start → loop → end` sound sets, measure RMS/peaks first and apply a **uniform gain adjustment across the group** so transitions stay seamless without sudden volume jumps.
3. **Ensure seamless Web Audio loops**: for looping clips, use a small `loopStart` / `loopEnd` inset (~30–40 ms) and short crossfades on `start → loop → end` transitions to prevent clicks or MP3 padding gaps.
