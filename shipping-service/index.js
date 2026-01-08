const { ApolloServer, gql } = require('apollo-server');
const { Pool } = require('pg');
const jwt = require('jsonwebtoken');
const fetch = require('node-fetch');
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

// ORDER SERVICE URL (WAJIB HOSTING)
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL; 
// contoh: https://order-service.up.railway.app/graphql

async function fetchOrderById(id, token) {
  const res = await fetch(ORDER_SERVICE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`
    },
    body: JSON.stringify({
      query: `
        query($id: ID!) {
          orderById(id: $id) {
            id
            userName
            userEmail
            status
          }
        }
      `,
      variables: { id }
    })
  });

  const json = await res.json();
  return json.data.orderById;
}

const resolvers = {
  Query: {
    myShippings: async (_, __, { user }) => {
      if (!user) throw new Error("Unauthorized");

      const res = await pool.query(
        "SELECT * FROM shippings WHERE user_email=$1 ORDER BY created_at DESC",
        [user.email]
      );
      return res.rows;
    },

    shippingById: async (_, { id }, { user }) => {
      if (!user) throw new Error("Unauthorized");

      const res = await pool.query("SELECT * FROM shippings WHERE id=$1", [id]);
      return res.rows[0];
    }
  },

  Mutation: {
    createShipping: async (_, { orderId, address, courier }, { token }) => {
      if (!token) throw new Error("Unauthorized");

      // 1. Ambil order dari Order Service (lintas kelompok)
      const order = await fetchOrderById(orderId, token);
      if (!order) throw new Error("Order not found");

      if (order.status !== "CREATED") {
        throw new Error("Order is not ready for shipping");
      }

      const trackingNumber = "TRK-" + Math.floor(Math.random() * 1000000000);

      // 2. Simpan snapshot ke database (PERMANEN)
      const res = await pool.query(
        `INSERT INTO shippings(
          order_id, user_name, user_email,
          address, courier, tracking_number, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [
          order.id,
          order.userName,
          order.userEmail,
          address,
          courier,
          trackingNumber,
          "PENDING"
        ]
      );

      return res.rows[0];
    },

    updateShippingStatus: async (_, { id, status }, { user }) => {
      if (!user || user.role !== 'admin') {
        throw new Error("Admin only");
      }

      const res = await pool.query(
        "UPDATE shippings SET status=$1 WHERE id=$2 RETURNING *",
        [status, id]
      );
      return res.rows[0];
    },

    deleteShipping: async (_, { id }, { user }) => {
      if (!user || user.role !== 'admin') {
        throw new Error("Admin only");
      }

      await pool.query("DELETE FROM shippings WHERE id=$1", [id]);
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
        return { user: decoded, token };
      } catch (err) {
        return {};
      }
    }
    return {};
  }
});

server.listen({ port: 4004 }).then(({ url }) => {
  console.log(`Shipping Service running at ${url}`);
});
