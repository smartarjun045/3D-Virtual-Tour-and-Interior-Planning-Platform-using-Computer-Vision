import torch
from torch import nn
from torch.nn import functional as F


def block(inputs, outputs):
    return nn.Sequential(nn.Conv2d(inputs, outputs, 3, padding=1), nn.ReLU(),
                         nn.Conv2d(outputs, outputs, 3, padding=1), nn.ReLU())


class FloorplanUNet(nn.Module):
    """Small five-class U-Net suitable for testing on a 4 GB GPU."""
    def __init__(self):
        super().__init__()
        self.encoder1 = block(3, 16)
        self.encoder2 = block(16, 32)
        self.bottleneck = block(32, 64)
        self.decoder2 = block(96, 32)
        self.decoder1 = block(48, 16)
        self.output = nn.Conv2d(16, 5, 1)

    def forward(self, x):
        a = self.encoder1(x)
        b = self.encoder2(F.max_pool2d(a, 2))
        c = self.bottleneck(F.max_pool2d(b, 2))
        d = self.decoder2(torch.cat((F.interpolate(c, size=b.shape[2:], mode="bilinear", align_corners=False), b), 1))
        e = self.decoder1(torch.cat((F.interpolate(d, size=a.shape[2:], mode="bilinear", align_corners=False), a), 1))
        return self.output(e)
