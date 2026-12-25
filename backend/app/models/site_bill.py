from typing import Optional

from sqlalchemy import Boolean, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import BaseModel


class SiteBill(BaseModel):
    """建站透明账单 / 运维开销记录"""

    __tablename__ = "site_bills"

    name: Mapped[str] = mapped_column(String(120), nullable=False, comment="项目名称")
    category: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="server",
        comment="分类: domain / server / storage / cdn / ai / other",
    )
    amount: Mapped[float] = mapped_column(Numeric(10, 2), nullable=False, default=0.0, comment="单次费用（元）")
    currency: Mapped[str] = mapped_column(String(12), nullable=False, default="CNY", comment="币种")
    billing_cycle: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default="yearly",
        comment="周期: yearly / monthly / one_time",
    )
    provider: Mapped[Optional[str]] = mapped_column(String(80), nullable=True, comment="服务商")
    paid_date: Mapped[str] = mapped_column(String(20), nullable=False, default="", comment="支付日期 YYYY-MM-DD")
    next_due_date: Mapped[Optional[str]] = mapped_column(String(20), nullable=True, comment="下次续费日期 YYYY-MM-DD")
    note: Mapped[Optional[str]] = mapped_column(Text, nullable=True, comment="说明备注")
    is_published: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False, comment="是否在前台公开")
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False, comment="排序权重")
