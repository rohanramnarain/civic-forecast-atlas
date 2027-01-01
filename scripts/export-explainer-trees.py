"""Export the first tree of each released ONNX model for the browser walkthrough."""
import json
from pathlib import Path

import onnx

from forecast_release import RELEASE

root = Path(__file__).resolve().parents[1]
release = root / "public/models" / RELEASE
trees = {}
for name in ("xgboost", "random_forest", "lightgbm"):
    graph = onnx.load(release / f"{name}.onnx").graph
    tree = next(n for n in graph.node if n.op_type == "TreeEnsembleRegressor")
    attrs = {a.name: onnx.helper.get_attribute_value(a) for a in tree.attribute}
    nodes = []
    for i, tree_id in enumerate(attrs["nodes_treeids"]):
        if tree_id != 0:
            continue
        assert attrs["nodes_nodeids"][i] == len(nodes)
        mode = attrs["nodes_modes"][i]
        if mode == b"LEAF":
            nodes.append(None)
        else:
            assert mode in (b"BRANCH_LEQ", b"BRANCH_LT")
            nodes.append([attrs["nodes_featureids"][i], attrs["nodes_values"][i],
                          attrs["nodes_truenodeids"][i], attrs["nodes_falsenodeids"][i]])
    modes = {m.decode() for i, m in enumerate(attrs["nodes_modes"]) if attrs["nodes_treeids"][i] == 0 and m != b"LEAF"}
    assert len(modes) == 1
    trees[name] = {"inclusive": modes.pop() == "BRANCH_LEQ", "nodes": nodes}
(release / "first-trees.json").write_text(json.dumps(trees, separators=(",", ":")) + "\n")
