"""Verify that the chat formatter stays in sync with the component gallery."""
import json
import re
import unittest
from pathlib import Path

if __package__:
    from .addons import validate
    from .crispdesk.instructions import instructions
else:
    from addons import validate
    from crispdesk.instructions import instructions


ROOT = Path(__file__).resolve().parents[1]
PROMPT = instructions()


class ChatInstructionsTest(unittest.TestCase):
    def test_flowcharts_default_to_left_to_right(self):
        self.assertIn("```mermaid\nflowchart LR\n", PROMPT)
        for path in ("SKILL.md", ".agents/skills/crisp-t3/SKILL.md", "references/components.md"):
            with self.subTest(path=path):
                text = (ROOT / path).read_text(encoding="utf-8")
                self.assertIn("flowchart LR", text)
                self.assertNotIn("手机优先 TD", text)

    def test_component_coverage(self):
        guide = (ROOT / "references/components.md").read_text(encoding="utf-8")
        expected = set(re.findall(r"^## .+ · ([a-z-]+)$", guide, re.M))
        blocks = re.findall(r"^```([a-z-]+)\n(.+?)\n```$", PROMPT, re.M | re.S)
        self.assertEqual(PROMPT.count("```"), 2 * len(blocks))
        actual = set()
        for name, body in blocks:
            if name == "mermaid":
                name += "-" + {"flowchart": "flowchart", "sequenceDiagram": "sequence"}[body.split()[0]]
            actual.add(name)
        self.assertEqual(actual, expected | {"sketch-draft"})
        self.assertRegex(PROMPT, r"(?m)^```\n\n### 第二天[^\n]*\n```sketch-timeline$")

    def test_chat_only(self):
        self.assertNotRegex(PROMPT, r"publish\.py|HERMES_HOME|MEDIA:|```(?:bash|shell)")
        self.assertLess(len(PROMPT), 4600)

    def test_draft_examples(self):
        skill = (ROOT / "SKILL.md").read_text(encoding="utf-8")
        pattern = r"^```sketch-draft\n(.+?)\n```$"
        examples = re.findall(pattern, skill, re.M | re.S)
        self.assertEqual(len(examples), 2)
        self.assertEqual(re.findall(pattern, PROMPT, re.M | re.S), examples[:1])
        base = validate(json.loads(examples[0]))
        manifest, html = examples[1].split("\n---\n")
        revised = validate(dict(json.loads(manifest), html=html))
        self.assertEqual(revised["id"], base["id"])
        self.assertNotEqual(revised["version"], base["version"])
        self.assertIn("window.crispLive.fields", html)
        self.assertTrue(html.endswith("</html>"))
        self.assertNotRegex(html, r"(?i)https?:|\b(?:src|href)\s*=|\b(?:fetch|localStorage|parent)\b")
        for text in (PROMPT, skill):
            self.assertIn("【调整组件", text)
            self.assertIn("sketch-x-", text)

    def test_live_examples(self):
        for text in (PROMPT, (ROOT / "references/components.md").read_text(encoding="utf-8")):
            examples = re.findall(r"^```sketch-live\n(.+?)\n```$", text, re.M | re.S)
            self.assertEqual(len(examples), 1)
            body = examples[0]
            self.assertTrue(body.lower().startswith("<!doctype html>") and body.endswith("</html>"))
            self.assertIn("<script>", body)
            self.assertIn("crispLive", body)
            self.assertNotRegex(body, r"(?i)https?:|\b(?:src|href)\s*=|\b(?:fetch|localStorage|parent)\b")
            self.assertIn("@asset:", text)


if __name__ == "__main__":
    unittest.main()
