/**
 * Every AI step in the product, each with its scored test (docs/build/AI_TESTS.md). A file of lib/, api/ or engine/src/
 * that calls a model and is not named here fails scripts/trial/ai_score.test.mjs, so no step ships without one.
 *
 * To add one: write scripts/trial/ai/<step>.mjs in the shape score.mjs describes (builder.mjs is the example), name it
 * here, and run node scripts/trial/ai_score.mjs, which spends nothing.
 */
import { BUILDER } from "./builder.mjs";
import { COLUMNS } from "./columns.mjs";
import { OWN_KINDS } from "./own_kinds.mjs";
import { PAPER } from "./paper.mjs";

export const STEPS = [BUILDER, OWN_KINDS, COLUMNS, PAPER];
