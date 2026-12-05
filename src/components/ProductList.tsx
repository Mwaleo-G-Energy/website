import { wixClientServer } from "@/lib/wixClientServer";
import { listProducts, type ProductPage } from "@/lib/storeProducts";
import { SITE_URL } from "@/lib/site";
import OrderOnWhatsApp from "./OrderOnWhatsApp";
import Pagination from "./Pagination";
import ProductCardView from "./ProductCard";

// Normalize category names so "Editors Choice" matches "Editor's Choice" etc.
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

const ProductList = async ({
    categoryId,
    categoryName,
    limit,
    searchParams,
    onSale,
    emptyMessage,
    productsPage,
    paginate = true,
    headingLevel = "h3",
}: {
    categoryId: string;
    categoryName?: string;
    limit?: number;
    searchParams?: any;
    onSale?: boolean;
    emptyMessage?: string;
    productsPage?: ProductPage;
    paginate?: boolean;
    headingLevel?: "h3" | "h4";
}) => {
    let page = productsPage;
    if (!page) {
        const wixClient = await wixClientServer();

        // If a category name is given, resolve it to a collection id (categoryId is the fallback)
        let resolvedCategoryId = categoryId;
        if (categoryName) {
            try {
                const cats = await wixClient.collections.queryCollections().find();
                const match = cats.items.find(
                    (c) => c.name && normalize(c.name) === normalize(categoryName)
                );
                if (match?._id) resolvedCategoryId = match._id;
            } catch (e) {
                console.error("ProductList: category lookup failed, using the given id", e);
            }
        }

        try {
            page = await listProducts((url, init) => wixClient.fetchWithAuth(url, init), {
                categoryId: resolvedCategoryId,
                name: searchParams?.name,
                type: searchParams?.type,
                min: searchParams?.min,
                max: searchParams?.max,
                sort: searchParams?.sort,
                page: searchParams?.page,
                limit,
                onSale,
            });
        } catch (e) {
            console.error("ProductList: product search failed", e);
            return (
                <p data-product-list-ready="error" className="mt-12 text-gray-500">
                    We could not load the products right now. Please refresh in a moment.
                </p>
            );
        }
    }

    if (page.items.length === 0) {
        return (
            <div data-product-list-ready="empty" className="mt-6">
                <p className="text-gray-600">{emptyMessage ?? "No products found."}</p>
                {/* A filter can leave the shopper on a page past the end, so keep a way back. */}
                {paginate && page.hasPrev && (
                    <div className="flex">
                        <Pagination currentPage={page.page} hasPrev={page.hasPrev} hasNext={page.hasNext} />
                    </div>
                )}
            </div>
        );
    }

    return (
        <div data-product-list-ready="ready" className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-12">
            {page.items.map((product) => (
                <div key={product.id} className="flex min-w-0 flex-col gap-2">
                    <ProductCardView product={product} headingLevel={headingLevel} />
                    <OrderOnWhatsApp compact name={product.name} url={`${SITE_URL}/${product.slug}`} />
                </div>
            ))}
            {paginate && <Pagination
                currentPage={page.page}
                hasPrev={page.hasPrev}
                hasNext={page.hasNext}
            />}
        </div>
    );
};

export default ProductList;
