// Vercel serverless entry: every /api/* request is routed here (see vercel.json)
// and handled by the same Express app used in local development.
import { createApp } from '../server/app';

export default createApp();
