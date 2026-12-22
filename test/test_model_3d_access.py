from html.parser import HTMLParser
from pathlib import Path
import unittest


INDEX = Path(__file__).resolve().parents[1] / "index.html"
TOUR_URL = "https://recorrido.santgenis3.com"
MODEL_URL = "https://maqueta.santgenis3.com"
NOTE = "Herramienta visual de trabajo. No sustituye los planos ni la documentación contractual."


class LandingParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.section_depth = 0
        self.in_model_section = False
        self.model_links = []
        self.model_images = []
        self.model_headings = []
        self.model_text = []
        self.nav_hrefs = []
        self._heading_depth = 0
        self._heading_text = []
        self._in_nav = False
        self._current_link = None
        self._current_link_text = []

    def handle_starttag(self, tag, attrs):
        attributes = dict(attrs)
        if tag == "nav":
            self._in_nav = True
        if tag == "section":
            self.section_depth += 1
            if attributes.get("id") == "model-3d":
                self.in_model_section = True
        elif tag == "a":
            if self._in_nav:
                self.nav_hrefs.append(attributes.get("href"))
            if self.in_model_section:
                self._current_link = attributes
                self._current_link_text = []
        elif self.in_model_section and tag == "img":
            self.model_images.append(attributes)
        elif self.in_model_section and tag in {"h1", "h2", "h3"}:
            self._heading_depth = 1
            self._heading_text = []

    def handle_data(self, data):
        if self.in_model_section:
            self.model_text.append(data)
        if self._heading_depth:
            self._heading_text.append(data)
        if self._current_link is not None:
            self._current_link_text.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self._current_link is not None:
            link = dict(self._current_link)
            link["text"] = " ".join("".join(self._current_link_text).split())
            self.model_links.append(link)
            self._current_link = None
            self._current_link_text = []
        if self._heading_depth and tag in {"h1", "h2", "h3"}:
            self.model_headings.append(" ".join("".join(self._heading_text).split()))
            self._heading_depth = 0
        if tag == "nav":
            self._in_nav = False
        if tag == "section" and self.in_model_section:
            self.in_model_section = False
        if tag == "section" and self.section_depth:
            self.section_depth -= 1


class Model3DAccessTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = INDEX.read_text(encoding="utf-8")
        cls.parser = LandingParser()
        cls.parser.feed(cls.html)

    def test_offers_virtual_tour_and_3d_model_links(self):
        self.assertIn("Explora el proyecto en 3D", self.parser.model_headings)
        self.assertEqual(len(self.parser.model_links), 2)

        tour, model = self.parser.model_links
        self.assertEqual(tour.get("text"), "Recorrido virtual")
        self.assertEqual(tour.get("href"), TOUR_URL)
        self.assertEqual(tour.get("class"), "btn")
        self.assertEqual(model.get("text"), "Maqueta 3D")
        self.assertEqual(model.get("href"), MODEL_URL)
        self.assertEqual(model.get("class"), "btn btn-outline")

        for link in self.parser.model_links:
            self.assertEqual(link.get("target"), "_blank")
            self.assertEqual(link.get("rel"), "noopener noreferrer")

    def test_does_not_send_visitors_to_the_stale_building_demo(self):
        self.assertNotIn('href="explora-edificio.html"', self.html)
        self.assertNotIn("sant-genis-3-maqueta.juan-vilade.chatgpt.site", self.html)
        self.assertNotIn("Abrir la maqueta 3D", self.html)

    def test_uses_an_isometric_no_envelope_model_preview(self):
        self.assertEqual(len(self.parser.model_images), 1)
        preview = self.parser.model_images[0]
        self.assertEqual(preview.get("src"), "img/maqueta-3d-isometrica-sin-envolvente.png")
        self.assertIn("isométrica", preview.get("alt", "").lower())
        self.assertIn("sin envolvente", preview.get("alt", "").lower())
        self.assertTrue((INDEX.parent / preview["src"]).is_file())

    def test_explains_that_the_model_is_not_contractual_documentation(self):
        copy = " ".join("".join(self.parser.model_text).split())
        self.assertIn(NOTE, copy)
        self.assertNotIn("pendiente de revisión técnica", copy)

    def test_does_not_add_extra_navigation_entries(self):
        self.assertEqual(self.parser.nav_hrefs.count("#model-3d"), 1)
        self.assertNotIn("#recorrido", self.parser.nav_hrefs)
        self.assertNotIn(TOUR_URL, self.parser.nav_hrefs)
        self.assertNotIn(MODEL_URL, self.parser.nav_hrefs)


if __name__ == "__main__":
    unittest.main()
