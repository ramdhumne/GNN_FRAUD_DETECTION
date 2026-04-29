"""
train.py — GNN Training Pipeline
Compatible with torch-geometric 2.7.0 + torch 2.11.0 without needing
pyg-lib or torch-sparse. Uses full-batch training with SAGEConv layers.
"""
import argparse
import logging
import os
import torch
import torch.nn as nn
from pathlib import Path
from sklearn.metrics import f1_score, roc_auc_score

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger(__name__)

# ── Locate processed artifacts ───────────────────────────────────────────── #

ROOT = Path(__file__).resolve().parents[2]

def find_graph_path() -> Path:
    """Find the pyg_graph.pt file in data/processed or data/testing_processed."""
    for candidate in [
        ROOT / "data" / "processed",
        ROOT / "data" / "testing_processed",
    ]:
        graph_path = candidate / "pyg_graph.pt"
        if graph_path.exists():
            return graph_path
    raise FileNotFoundError(
        "No graph found. Run: python -m src.ingestion.build_graph"
    )


# ── Load graph data ───────────────────────────────────────────────────────── #

def load_graph_data(graph_path: Path):
    """Load PyG Data object and create train/val/test masks."""
    log.info("Loading graph from %s", graph_path)
    data = torch.load(graph_path, weights_only=False)
    
    n = data.num_nodes
    idx = torch.randperm(n)
    train_idx = idx[:int(0.7 * n)]
    val_idx   = idx[int(0.7 * n):int(0.85 * n)]
    test_idx  = idx[int(0.85 * n):]

    train_mask = torch.zeros(n, dtype=torch.bool)
    val_mask   = torch.zeros(n, dtype=torch.bool)
    test_mask  = torch.zeros(n, dtype=torch.bool)
    train_mask[train_idx] = True
    val_mask[val_idx]     = True
    test_mask[test_idx]   = True

    log.info("Nodes: %d  |  Edges: %d  |  Fraud: %d (%.1f%%)",
             n, data.edge_index.shape[1], int(data.y.sum()), 
             100*data.y.float().mean())
    log.info("Train: %d | Val: %d | Test: %d",
             train_mask.sum(), val_mask.sum(), test_mask.sum())

    data.train_mask = train_mask
    data.val_mask = val_mask
    data.test_mask = test_mask
    
    return data


# ── GNN Model (GraphSAGE — no pyg-lib needed) ────────────────────────────── #

from torch_geometric.nn import SAGEConv

class FraudGNN(nn.Module):
    def __init__(self, in_dim: int, hidden_dim: int = 64, dropout: float = 0.3):
        super().__init__()
        self.conv1   = SAGEConv(in_dim, hidden_dim)
        self.conv2   = SAGEConv(hidden_dim, hidden_dim // 2)
        self.head    = nn.Linear(hidden_dim // 2, 1)
        self.dropout = nn.Dropout(dropout)
        self.norm1   = nn.LayerNorm(hidden_dim)
        self.norm2   = nn.LayerNorm(hidden_dim // 2)

    def forward(self, x, edge_index):
        x = self.conv1(x, edge_index)
        x = self.norm1(x)
        x = torch.relu(x)
        x = self.dropout(x)
        x = self.conv2(x, edge_index)
        x = self.norm2(x)
        x = torch.relu(x)
        return self.head(x).squeeze(-1)          # [N] logits


# ── Training ─────────────────────────────────────────────────────────────── #

def train_one_epoch(model, data, train_mask, optimizer, criterion, device):
    model.train()
    data = data.to(device)

    optimizer.zero_grad()
    logits = model(data.x, data.edge_index)
    loss   = criterion(logits[train_mask], data.y[train_mask].float())
    loss.backward()
    nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    optimizer.step()
    return loss.item()


@torch.no_grad()
def evaluate(model, data, mask, device):
    model.eval()
    data = data.to(device)

    logits = model(data.x, data.edge_index).cpu()
    probs  = torch.sigmoid(logits[mask]).numpy()
    labels = data.y[mask].int().numpy()
    preds  = (probs > 0.5).astype(int)

    auc = roc_auc_score(labels, probs) if labels.sum() > 0 else 0.0
    f1  = f1_score(labels, preds, zero_division=0)
    return auc, f1


# ── Main ─────────────────────────────────────────────────────────────────── #

def main(args):
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    log.info("Device: %s", device)

    graph_path = find_graph_path()
    log.info("Loading data from: %s", graph_path)
    data = load_graph_data(graph_path)

    # Class weights for imbalanced data
    pos   = float(data.y[data.train_mask].sum())
    neg   = float((~data.y[data.train_mask].bool()).sum())
    pw    = torch.tensor([neg / max(pos, 1)], dtype=torch.float32).to(device)
    criterion = nn.BCEWithLogitsLoss(pos_weight=pw)

    model = FraudGNN(in_dim=data.x.shape[1], hidden_dim=64, dropout=0.3).to(device)
    total_params = sum(p.numel() for p in model.parameters())
    log.info("Model parameters: %d", total_params)

    optimizer = torch.optim.Adam(model.parameters(), lr=args.lr, weight_decay=1e-4)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=args.epochs)

    best_val_auc = 0.0
    save_dir = ROOT / "models"
    save_dir.mkdir(exist_ok=True)
    save_path = save_dir / "fraud_gnn.pt"

    log.info("Starting training …")
    for epoch in range(1, args.epochs + 1):
        loss = train_one_epoch(
            model, data, data.train_mask, optimizer, criterion, device)
        scheduler.step()

        if epoch % 5 == 0 or epoch == 1:
            val_auc, val_f1 = evaluate(model, data, data.val_mask, device)
            log.info(
                "Epoch %03d/%d  loss=%.4f  val_auc=%.4f  val_f1=%.4f",
                epoch, args.epochs, loss, val_auc, val_f1
            )
            if val_auc > best_val_auc:
                best_val_auc = val_auc
                torch.save(model.state_dict(), save_path)

    # Final test evaluation
    model.load_state_dict(torch.load(save_path, map_location=device))
    test_auc, test_f1 = evaluate(model, data, data.test_mask, device)
    log.info("=" * 50)
    log.info("  Test AUC : %.4f", test_auc)
    log.info("  Test F1  : %.4f", test_f1)
    log.info("  Model saved → %s", save_path)
    log.info("=" * 50)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--lr",     type=float, default=0.001)
    main(parser.parse_args())