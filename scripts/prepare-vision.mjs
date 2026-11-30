// Serve MediaPipe from the same origin as the camera screen.
import { cp } from "node:fs/promises";
await cp("node_modules/@mediapipe/tasks-vision/wasm", "public/vision-wasm", {
  recursive: true,
});
