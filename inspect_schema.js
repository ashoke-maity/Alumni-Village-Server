const { Client } = require('pg');
require('dotenv').config();

async function inspect() {
  console.log("Connecting to database: ", process.env.DATABASE ? "DATABASE URI present" : "No DATABASE URI");
  
  const client = new Client({
    connectionString: process.env.DATABASE,
    ssl: {
      rejectUnauthorized: false
    }
  });

  try {
    await client.connect();
    console.log("Successfully connected to NeonDB.");

    // Query tables in all non-system schemas
    const tablesResult = await client.query(`
      SELECT table_schema, table_name 
      FROM information_schema.tables 
      WHERE table_schema NOT IN ('pg_catalog', 'information_schema') 
      ORDER BY table_schema, table_name;
    `);

    const rows = tablesResult.rows;
    console.log("All non-system tables:", rows);

    if (rows.length === 0) {
      console.log("No tables found in any non-system schema!");
      await client.end();
      return;
    }

    const schemaInfo = {};
    const tables = rows.map(r => r.table_name);

    for (const row of rows) {
      const schema = row.table_schema;
      const table = row.table_name;
      
      // Query columns for each table
      const columnsResult = await client.query(`
        SELECT column_name, data_type, is_nullable, column_default 
        FROM information_schema.columns 
        WHERE table_schema = $1 AND table_name = $2
        ORDER BY ordinal_position;
      `, [schema, table]);

      const key = schema === 'public' ? table : `${schema}.${table}`;
      schemaInfo[key] = columnsResult.rows.map(col => ({
        column: col.column_name,
        type: col.data_type,
        nullable: col.is_nullable,
        default: col.column_default
      }));
    }

    const fs = require('fs');
    fs.writeFileSync('schema_inspection.json', JSON.stringify(schemaInfo, null, 2));
    console.log("Schema inspection completed. Saved to schema_inspection.json");

  } catch (err) {
    console.error("Inspection error:", err);
  } finally {
    await client.end();
  }
}

inspect();
