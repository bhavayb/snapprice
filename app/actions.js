"use server"
import { scrapeProduct } from "@/lib/firecrwal";
import { createClient } from "@/utils/supabase/server"
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath('/');
  redirect("/");
}

export async function addProduct(formData) {
  const url = formData.get('url');
  if (!url) {
    return { error: 'Product URL is required' };
  }
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return { error: 'User not authenticated' };
    }
    // scrape product data
    const productData = await scrapeProduct(url);
    if (!productData.productName || !productData.currentPrice) {
      return { error: 'Failed to extract product data from the provided URL' };
    }
    const newPrice = parseFloat(productData.currentPrice);
    const currency = productData.currencyCode || 'USD';
    const { data: existingProduct } = await supabase.from("products").select("id, current_price").eq("user_id", user.id).eq("url", url).single();

    const isUpdate = !!existingProduct;

    // upsert product in database
    const { data: product, error } = await supabase.from("products").upsert({
      user_id: user.id,
      url,
      name: productData.productName,
      current_price: newPrice,
      currency: currency,
      image_url: productData.productImageUrl,
      updated_at: new Date().toISOString(),
    },
      {
        onConflict: "user_id,url", // Unique constraint on user_id + url
        ignoreDuplicates: false, // Always update if exists
      }
    )
    .select()
    .single();

    if (error) {
      console.error('Error upserting product:', error);
      return { error: 'Failed to add/update product: ' + error.message };
    }
    // add to price history if price changed or new product
    const shouldAddPriceHistory = !isUpdate || (existingProduct.current_price !== newPrice);

    if(shouldAddPriceHistory){
      const { data: priceHistory, error: priceHistoryError } = await supabase.from("price_history").insert({
        product_id: product.id,
        price: newPrice,
        currency: currency,
      });
    }
    revalidatePath('/');
    return { success: true, product , message: isUpdate ? 'Product updated successfully' : 'Product added successfully' };

  } catch (error) {
    console.error('Error in addProduct action:', error);
    return { error: 'An unexpected error occurred: ' + error.message };
  }
}


export async function deleteProduct(productId) {
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("products")
      .delete()
      .eq("id", productId);

    if (error) throw error;

    revalidatePath("/");
    return { success: true  };
  } catch (error) {
    return { error: error.message };
  }
}

export async function getProducts() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error("Get products error:", error);
    return [];
  }
}

export async function getPriceHistory(productId) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("price_history")
      .select("*")
      .eq("product_id", productId)
      .order("checked_at", { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error("Get price history error:", error);
    return [];
  }
}