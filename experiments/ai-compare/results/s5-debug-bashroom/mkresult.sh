#!/bin/bash
# ./mkresult.sh NAME AGENTID TOTAL TOOLUSES MS < report  (writes NAME.result.md)
name=$1 id=$2 total=$3 uses=$4 ms=$5
{ echo "# $name: result of the Agent tool"
  echo
  echo "- total_tokens: $total"
  echo "- tool_uses: $uses (the task notification; the transcript has one more tool call, the SubagentHandback that delivered the report)"
  echo "- duration_ms: $ms"
  echo "- ended: within the limits (300 tool uses, 1 M tokens)"
  echo "- model: claude-opus-5-5 (general-purpose subagent, no context, default effort)"
  echo "- transcript: $name.transcript.jsonl (agent $id)"
  echo "- The Agent tool returned at once (background); the numbers are from its task notification."
  echo
  echo "## Final report (as the subagent gave it)"
  echo
  cat; } > "$name.result.md"
