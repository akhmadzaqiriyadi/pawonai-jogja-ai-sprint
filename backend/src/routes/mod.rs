pub mod auth;
pub mod health;
pub mod master;
pub mod operations;
pub mod store;

use axum::{
    Router,
    routing::{get, patch, post},
};

use crate::state::AppState;

pub fn router() -> Router<AppState> {
    let pawon_routes = Router::new()
        .route("/dashboard/summary", get(operations::dashboard_summary))
        .route("/auth/login", post(auth::auth_login))
        .route("/auth/logout", post(auth::auth_logout))
        .route(
            "/auth/me",
            get(auth::auth_me).patch(auth::auth_update_profile),
        )
        .route(
            "/store-profile",
            get(store::get_store_profile)
                .patch(store::update_store_profile)
                .put(store::update_store_profile),
        )
        .route(
            "/demo-clock",
            get(store::get_demo_clock)
                .patch(store::update_demo_clock)
                .put(store::update_demo_clock),
        )
        .route("/activity-logs", get(store::list_activity_logs))
        // Categories
        .route(
            "/categories",
            get(master::list_categories).post(master::create_category),
        )
        .route(
            "/categories/{id}",
            patch(master::update_category).delete(master::delete_category),
        )
        // Suppliers
        .route(
            "/suppliers",
            get(master::list_suppliers).post(master::create_supplier),
        )
        .route(
            "/suppliers/{id}",
            get(master::get_supplier)
                .patch(master::update_supplier)
                .delete(master::delete_supplier),
        )
        // Ingredients & Stock
        .route(
            "/ingredients",
            get(master::list_ingredients).post(master::create_ingredient),
        )
        .route(
            "/ingredients/{id}",
            get(master::get_ingredient)
                .patch(master::update_ingredient)
                .delete(master::delete_ingredient),
        )
        // Products & BOM HPP
        .route(
            "/products",
            get(master::list_products).post(master::create_product),
        )
        .route(
            "/products/{id}",
            get(master::get_product)
                .put(master::update_product)
                .patch(master::update_product)
                .delete(master::delete_product),
        )
        // Shopping Items
        .route(
            "/shopping-items",
            get(operations::list_shopping_items).post(operations::create_shopping_item),
        )
        .route(
            "/shopping-items/{id}",
            get(operations::get_shopping_item)
                .patch(operations::update_shopping_item)
                .delete(operations::delete_shopping_item),
        )
        // Purchases (Kulakan)
        .route(
            "/purchases",
            get(operations::list_purchases).post(operations::create_purchase),
        )
        .route(
            "/purchases/{id}",
            get(operations::get_purchase)
                .put(operations::update_purchase)
                .patch(operations::update_purchase)
                .delete(operations::delete_purchase),
        )
        // Orders
        .route(
            "/orders",
            get(operations::list_orders).post(operations::create_order),
        )
        .route(
            "/orders/{id}",
            get(operations::get_order)
                .put(operations::update_order)
                .patch(operations::update_order)
                .delete(operations::delete_order),
        )
        // Sales (Kasir POS)
        .route(
            "/sales",
            get(operations::list_sales).post(operations::create_sale),
        )
        .route(
            "/sales/{id}",
            get(operations::get_sale)
                .put(operations::update_sale)
                .patch(operations::update_sale)
                .delete(operations::delete_sale),
        );

    Router::new()
        .route("/health", get(health::health_check))
        .route("/api/v1/health", get(health::health_check))
        .nest("/api/v1/pawon", pawon_routes)
}
