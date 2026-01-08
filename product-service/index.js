const { ApolloServer, gql } = require('apollo-server');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const fs = require('fs');

const typeDefs = gql(fs.readFileSync('./schema.graphql', { encoding: 'utf-8' }));

const pool = new Pool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  port: 5432
});

const JWT_SECRET = process.env.JWT_SECRET || "supersecret";

const resolvers = {
  Query: {
    products: async () => {
      const res = await pool.query("SELECT * FROM products ORDER BY id ASC");
      return res.rows;
    },
    productById: async (_, { id }) => {
      const res = await pool.query("SELECT * FROM products WHERE id=$1", [id]);
      return res.rows[0];
    }
  },

  Mutation: {
    createProduct: async (_, args, { user }) => {
      if (!user || user.role !== 'admin') {
        throw new Error("Unauthorized. Admin only.");
      }

      const res = await pool.query(
        `INSERT INTO products(name, sku, category, price, stock, description)
         VALUES($1,$2,$3,$4,$5,$6) RETURNING *`,
        [args.name, args.sku, args.category, args.price, args.stock, args.description]
      );

      return res.rows[0];
    },

    updateProduct: async (_, args, { user }) => {
      if (!user || user.role !== 'admin') {
        throw new Error("Unauthorized. Admin only.");
      }

      const fields = [];
      const values = [];
      let i = 1;

      for (const key in args) {
        if (key !== 'id' && args[key] !== undefined) {
          fields.push(`${key}=$${i}`);
          values.push(args[key]);
          i++;
        }
      }

      values.push(args.id);

      const res = await pool.query(
        `UPDATE products SET ${fields.join(", ")} WHERE id=$${i} RETURNING *`,
        values
      );

      return res.rows[0];
    },

    deleteProduct: async (_, { id }, { user }) => {
      if (!user || user.role !== 'admin') {
        throw new Error("Unauthorized. Admin only.");
      }

      await pool.query("DELETE FROM products WHERE id=$1", [id]);
      return true;
    }
  }
};

const server = new ApolloServer({
  typeDefs,
  resolvers,
  context: ({ req }) => {
    const auth = req.headers.authorization || "";
    if (auth.startsWith("Bearer ")) {
      const token = auth.replace("Bearer ", "");
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        return { user: decoded };
      } catch (err) {
        return {};
      }
    }
    return {};
  }
});

server.listen({ port: 4002 }).then(({ url }) => {
  console.log(`Product Service running at ${url}`);
});
