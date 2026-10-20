"""kit/hf/mounts.py: a mount's dur retimes its catalog piece, so the piece never exits early with its box on screen."""
import sys
from pathlib import Path

KIT = Path(__file__).resolve().parents[1] / "kit"
sys.path.insert(0, str(KIT / "hf"))
import mounts  # noqa: E402


def test_retimed_changes_only_the_pieces_own_length():
    text = ('<html data-composition-duration="3.5"><div id="root" data-duration="3.5">'
            '<div class="clip" data-start="0" data-duration="3.5"></div><i data-duration="0.6"></i></div></html>')
    out = mounts.retimed(text, 3.5, 4.8)
    assert out.count('"4.8"') == 3
    assert 'data-duration="0.6"' in out and '"3.5"' not in out


def test_piece_file_copies_as_is_or_retimed(tmp_path):
    own = mounts.own_length(mounts.manifest()["marker-highlight"])
    assert own == 3.5
    same = mounts.piece_file(tmp_path, 0, dict(name="marker-highlight", dur=3.5))
    longer = mounts.piece_file(tmp_path, 1, dict(name="marker-highlight", dur=4.8))
    assert same == "marker-highlight.html" and longer == "marker-highlight--m1.html"
    html = (tmp_path / "compositions/catalog" / longer).read_text()
    assert 'id="root" data-composition-id="marker-highlight" data-duration="4.8"' in html


def test_install_points_each_mount_at_its_file(tmp_path):
    tpl = '<div id="root" data-composition-id="film" data-start="0"></div>'
    out = mounts.install(tmp_path, [dict(name="push-in", vars=dict(text="Read the diff")),
                                    dict(name="push-in", dur=6, vars=dict(text="Then ship"))], [1.0, 5.0], tpl, look="canvas_studio")
    assert 'data-composition-src="compositions/catalog/push-in.html"' in out
    assert 'data-composition-src="compositions/catalog/push-in--m1.html" data-start="5.0000" data-duration="6.0000"' in out
