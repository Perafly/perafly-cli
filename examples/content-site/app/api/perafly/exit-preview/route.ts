/* Leaves the draft preview: ends the preview session, clears its cookies and goes back to `?to=`. */
import { exitPreviewHandler } from "@perafly/site/next";

export const GET = exitPreviewHandler();
