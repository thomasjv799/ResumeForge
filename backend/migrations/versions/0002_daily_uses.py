"""count daily uses apart from the work"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "daily_uses",
        sa.Column("person", sa.String(64), primary_key=True),
        sa.Column("day", sa.Date(), primary_key=True),
        sa.Column("kind", sa.String(16), primary_key=True),
        sa.Column("used", sa.Integer(), nullable=False),
        schema="app",
    )
    op.execute("alter table app.daily_uses enable row level security")


def downgrade() -> None:
    op.drop_table("daily_uses", schema="app")
