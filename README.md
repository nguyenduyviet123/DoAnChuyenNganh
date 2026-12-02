# Fresh Garden Bakery Website

Fresh Garden is a bakery e-commerce website where customers can browse products, manage a cart, place orders, and ask the AI chatbot for help. The project uses a JavaScript frontend, a Node.js/Express API, and Microsoft SQL Server.

## Main Features

- Product catalog, categories, store information, news, and promotions
- Customer registration, login, shopping cart, and order management
- Admin tools for products, orders, customers, and discount codes
- Chatbot powered by Google Gemini with product data from SQL Server

## Run Locally

1. Install Node.js and start Microsoft SQL Server.
2. Create the database by running `database/FreshGarden_SQLServer.sql` in SQL Server Management Studio.

   **Warning:** This script drops and recreates `FreshGardenDB`. Back up existing data before running it.

3. Create `backend/.env` and configure your database credentials and a JWT secret of at least 32 characters. Add `GEMINI_API_KEY` to enable AI replies.
4. Start the backend:

   ```bash
   cd backend
   npm install
   npm start
   ```

5. Open [http://localhost:5000](http://localhost:5000).

## Project Structure

- `pages/` — website pages
- `assets/` — images and static assets
- `database/` — SQL setup and migration scripts
- `backend/` — API routes, controllers, services, and database connection
- `chatbot.js` and `chatbot.css` — chatbot interface

The chatbot supports guest conversations, while signed-in users' chat history is stored in SQL Server. Inactive sessions are automatically closed after 30 minutes while the backend is running.
