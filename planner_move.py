from workspace_api import Base
from sqlalchemy import create_engine, inspect
import hashlib

def engine(url):
    return create_engine("postgresql+psycopg://"+url.split("://",1)[1],hide_parameters=True)

def move(source,target):
    tables=Base.metadata.sorted_tables
    with engine(source).begin() as src, engine(target).begin() as dst:
        src.exec_driver_sql("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        if inspect(dst).get_table_names(schema="public"):
            raise RuntimeError("Destination not empty")
        if set(inspect(src).get_table_names(schema="public"))!={t.name for t in tables}:
            raise RuntimeError("Unexpected source schema")
        Base.metadata.create_all(dst)
        for t in tables:
            cols=', '.join(c.name for c in t.columns)
            keys=', '.join(c.name for c in t.primary_key.columns)
            stmt=f"COPY (SELECT {cols} FROM {t.name} ORDER BY {keys}) TO STDOUT"
            with src.connection.driver_connection.cursor() as a, dst.connection.driver_connection.cursor() as b:
                original,restored=hashlib.sha256(),hashlib.sha256()
                with a.copy(stmt) as reader, b.copy(f"COPY {t.name} ({cols}) FROM STDIN") as writer:
                    for data in reader:
                        original.update(data)
                        writer.write(data)
                with b.copy(stmt) as reader:
                    for data in reader:
                        restored.update(data)
                if original.digest()!=restored.digest():
                    raise RuntimeError("Data mismatch: "+t.name)
            print(t.name,dst.exec_driver_sql("select count(*) from "+t.name).scalar_one())
        dst.exec_driver_sql("SELECT setval(pg_get_serial_sequence('planner_review_events','id'), COALESCE(MAX(id),1), MAX(id) IS NOT NULL) FROM planner_review_events")


def prepare(source, target):
    with engine(target).connect() as dst, engine(source).connect() as src:
        if inspect(dst).get_table_names(schema="public"):
            raise RuntimeError("Destination not empty")
        names = {t.name for t in Base.metadata.sorted_tables}
        if set(inspect(src).get_table_names(schema="public")) != names:
            raise RuntimeError("Unexpected source schema")
        size = src.exec_driver_sql(
            "SELECT sum(pg_total_relation_size(relid)) FROM pg_stat_user_tables"
        ).scalar_one()
        print("Workspace preflight bytes", size, flush=True)
        if not size or size > 800000000:
            raise RuntimeError("Review storage capacity before migration")


def wait_for_cutover(source, target):
    import time
    # Only a database administrator can signal the copy after the old
    # service has drained. No public migration endpoint.
    for _ in range(240):
        time.sleep(5)
        try:
            with engine(target).connect() as conn:
                if not conn.exec_driver_sql(
                    "SELECT to_regnamespace('planner_cutover_ready') IS NOT NULL"
                ).scalar_one():
                    continue
            move(source, target)
            print("Workspace copy verified", flush=True)
        except Exception as exc:
            print("Workspace transfer stopped", type(exc).__name__, flush=True)
        return
