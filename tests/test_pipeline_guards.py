import ast
import unittest
from pathlib import Path


class PipelineGuardRegressionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tree = ast.parse((Path(__file__).parents[1] / "app" / "main.py").read_text(encoding="utf-8"))
        cls.functions = {
            node.name: node for node in cls.tree.body if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef))
        }

    def test_editor_export_always_releases_download_lock(self):
        node = self.functions["editor_export"]
        release_in_finally = False
        for child in ast.walk(node):
            if isinstance(child, ast.Try):
                for stmt in child.finalbody:
                    for sub in ast.walk(stmt):
                        if (
                            isinstance(sub, ast.Call)
                            and isinstance(sub.func, ast.Attribute)
                            and isinstance(sub.func.value, ast.Name)
                            and sub.func.value.id == "DOWNLOAD_LOCK"
                            and sub.func.attr == "release"
                        ):
                            release_in_finally = True
        self.assertTrue(release_in_finally, "editor_export must release the shared media lock on every exit path")

    def test_instagram_preserves_source_until_hdr_detection(self):
        node = self.functions["download"]
        guarded = False
        for child in ast.walk(node):
            if isinstance(child, ast.Call) and isinstance(child.func, ast.Name) and child.func.id == "ensure_mp4_container":
                for keyword in child.keywords:
                    if keyword.arg == "preserve_source":
                        guarded = "is_instagram" in ast.unparse(keyword.value)
        self.assertTrue(guarded, "Instagram source must not be transcoded before HDR metadata is inspected")

    def test_native_hdr_requires_ten_bit_hevc_and_validates_output_metadata(self):
        node = self.functions["download"]
        source = ast.get_source_segment((Path(__file__).parents[1] / "app" / "main.py").read_text(encoding="utf-8"), node)
        self.assertIn("source_pix_fmt", source)
        self.assertIn('("10", "12")', source)
        self.assertIn("HDR metadata remux failed", source)
        self.assertIn("native HDR stream preserved", source)
        self.assertIn("native HDR verification failed", source)

    def test_native_uhd_choices_and_download_verification_are_present(self):
        source = (Path(__file__).parents[1] / "app" / "main.py").read_text(encoding="utf-8")
        self.assertIn("has_native_resolution(info, 2160, 3840)", source)
        self.assertIn("has_native_resolution(info, 4320, 7680)", source)
        self.assertIn('req.quality == "uhd4k"', source)
        self.assertIn('req.quality == "uhd8k"', source)
        self.assertIn("native_resolution_selector", source)

    def test_uhd_download_defaults_to_source_mode_in_mobile_ui(self):
        app_js = (Path(__file__).parents[1] / "app" / "static" / "app.js").read_text(encoding="utf-8")
        self.assertIn('["4k60","uhd4k","uhd8k"]', app_js)
        self.assertIn('$("outputMode").value="source"', app_js)

    def test_mobile_resolve_has_timeout_and_media_type_refresh(self):
        app_js = (Path(__file__).parents[1] / "app" / "static" / "app.js").read_text(encoding="utf-8")
        self.assertIn("new AbortController()", app_js)
        self.assertIn("clearTimeout(timeoutId)", app_js)
        self.assertIn('$("mediaType").addEventListener("change",updateDownloadHref)', app_js)


if __name__ == "__main__":
    unittest.main()
