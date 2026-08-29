/// <reference path="../markdown.d.ts" />

export * as SkillPlugin from "./skill"

import { define } from "./internal"
import { Effect } from "effect"
import { AbsolutePath } from "../schema"
import { SkillV2 } from "../skill"
import customizeOpencodeContent from "./skill/customize-opencode.md" with { type: "text" }
import quantResearchContent from "./skill/quant-research.md" with { type: "text" }

export const CustomizeOpencodeContent = customizeOpencodeContent
export const QuantResearchContent = quantResearchContent

export const Plugin = define({
  id: "skill",
  effect: Effect.fn(function* (ctx) {
    yield* ctx.skill.transform((draft) => {
      draft.source(
        SkillV2.EmbeddedSource.make({
          type: "embedded",
          skill: SkillV2.Info.make({
            name: "customize-opencode",
            description:
              "Use ONLY when the user is editing or creating opencode's own configuration: opencode.json, opencode.jsonc, files under .opencode/, or files under ~/.config/opencode/. Also use when creating or fixing opencode agents, subagents, commands, skills, plugins, MCP servers, or permission rules. Do not use for the user's own application code, or for any project that is not configuring opencode itself.",
            location: AbsolutePath.make("/builtin/customize-opencode.md"),
            content: CustomizeOpencodeContent,
          }),
        }),
      )
      draft.source(
        SkillV2.EmbeddedSource.make({
          type: "embedded",
          skill: SkillV2.Info.make({
            name: "quant-research",
            description:
              "Use when researching quantitative-finance papers (SSRN, arXiv) or turning a trading rule into a backtested strategy: skim papers, triage whether the rule is implementable, backtest with an out-of-sample split and parameter robustness via quant_backtest, and log the verdict. Triggers on: quant, trading strategy, paper to strategy, backtest, SSRN, arXiv, mean reversion, momentum, TSI, RSI, Bollinger, dual momentum.",
            location: AbsolutePath.make("/builtin/quant-research.md"),
            content: QuantResearchContent,
          }),
        }),
      )
    })
  }),
})
