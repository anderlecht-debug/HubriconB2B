#!/usr/bin/env node
// A new VAPID key pair for web push (docs/history/SPEC.md section 8, task 7g-2; lib/push.js).
//   node scripts/vapid-keys.mjs
// Prints the two lines to add in Vercel's environment variables (and the GitHub secrets the hourly
// catch-up reads). The private key is a secret: it goes into Vercel and GitHub only, never into git or
// a document. Changing the pair later turns every owner's alerts off until they turn them on again.
import { newVapidKeys } from "../lib/push.js";

const { publicKey, privateKey } = newVapidKeys();
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
