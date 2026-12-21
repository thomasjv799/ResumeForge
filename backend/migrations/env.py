from alembic import context
from sqlalchemy import create_engine, text

from app.core.config import get_settings
from app.db.models import Base

url = context.config.get_main_option("sqlalchemy.url") or get_settings().sqlalchemy_url

with create_engine(url).connect() as connection:
    connection.execute(text("create schema if not exists app"))
    connection.commit()
    context.configure(connection=connection, target_metadata=Base.metadata, version_table_schema="app", include_schemas=True,
                      include_name=lambda name, kind, _: kind != "schema" or name == "app")
    with context.begin_transaction():
        context.run_migrations()
