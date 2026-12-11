// The prompts generation uses. The rules every scene call shares, the one-shot contract, the patch rules and the
// critic come from proto/pipeline/prompts, where they were measured; agent.md is the same agent contract for the
// tools this client offers in place of the prototype's command line.
import common from '../../../../proto/pipeline/prompts/common.md?raw';
import contract from '../../../../proto/pipeline/prompts/c.md?raw';
import patchRules from '../../../../proto/pipeline/prompts/patch.md?raw';
import critic from '../../../../proto/pipeline/prompts/critic.md?raw';
import agent from './agent.md?raw';

/** System prompt of a patch: the shared rules, the one-shot contract, the patch rules. */
/** The user's general rules as a block of the system prompt; nothing where there are none. */
export const withRules = (system: string, rules?: string) => (rules?.trim() ? `${system}\n\nThe user's general rules for every talk (they come before your own taste, after the exact words):\n${rules.trim()}` : system);

export const PATCH_SYSTEM = common + contract + '\n\n' + patchRules.trimEnd();
/** System prompt of a redesign agent. */
export const AGENT_SYSTEM = common + agent;
/** System prompt of the critic: scores, a note and three fixes. */
export const CRITIC_SYSTEM = critic.trimEnd();
