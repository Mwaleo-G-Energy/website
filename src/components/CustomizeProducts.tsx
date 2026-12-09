"use client";

import { products } from "@wix/stores";
import { useState } from "react";
import Add from "./Add";
import { priceLabel, QUOTE_PRICE_LABEL, variantPrice } from "@/lib/purchasePrice";

const CustomizeProducts = ({ productId, variants, productOptions, managed, basePrice, openingPrice, openingInStock, priceVaries, stockNumber }: {
    productId: string;
    variants: products.Variant[];
    productOptions: products.ProductOption[];
    managed: boolean;
    basePrice: number | null;
    openingPrice: number | null;
    openingInStock: boolean;
    priceVaries: boolean;
    stockNumber: number;
}) => {
    const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
    const completeSelection = productOptions.every(option => option.name && selectedOptions[option.name]);
    const selectedVariant = managed && completeSelection ? variants.find(variant =>
        variant.variant?.visible !== false && Object.entries(selectedOptions).every(
            ([name, choice]) => variant.choices?.[name] === choice
        )
    ) : undefined;
    const hasPrice = managed ? variants.some(variant => variant._id && variant.variant?.visible !== false &&
        variantPrice(variant.variant?.priceData, true, basePrice) !== null) : basePrice !== null;
    const amount = variantPrice(selectedVariant?.variant?.priceData, managed, basePrice);
    const canShowSelection = managed ? Boolean(selectedVariant?._id) : completeSelection;

    const handleOptionSelect = (optionType: string, choice: string) => {
        setSelectedOptions((prev) => ({ ...prev, [optionType]: choice }));
    };

    const isVariantInStock = (choices: { [key: string]: string }) => {
        if (!managed) return stockNumber > 0;
        return variants.some((variant) => {
            const variantChoices = variant.choices;
            if (!variantChoices || variant.variant?.visible === false) return false;

            return (
                Object.entries(choices).every(
                    ([key, value]) => variantChoices[key] === value
                ) &&
                (variant.stock?.quantity ?? (variant.stock?.inStock ? 1 : 0)) > 0
            );
        });
    };

    return (
        <div className="flex flex-col gap-6">
            {productOptions.map((option) => (
                <div className="flex flex-col gap-4" key={option.name}>
                    <h4 className="font-medium">Choose a {option.name}</h4>
                    <ul className="flex flex-wrap items-center gap-3">
                        {option.choices?.map((choice) => {
                            const disabled = !isVariantInStock({
                                ...selectedOptions,
                                [option.name!]: choice.description!,
                            });

                            const selected =
                                selectedOptions[option.name!] === choice.description;

                            const clickHandler = disabled
                                ? undefined
                                : () => handleOptionSelect(option.name!, choice.description!);

                            return option.name === "Color" ? (
                                <li
                                    className="w-8 h-8 rounded-full ring-1 ring-gray-300 relative"
                                    style={{
                                        backgroundColor: choice.value,
                                        cursor: disabled ? "not-allowed" : "pointer",
                                    }}
                                    onClick={clickHandler}
                                    key={choice.description}
                                >
                                    {selected && (
                                        <div className="absolute w-10 h-10 rounded-full ring-2 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2" />
                                    )}
                                    {disabled && (
                                        <div className="absolute w-10 h-[2px] bg-red-400 rotate-45 top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2" />
                                    )}
                                </li>
                            ) : (
                                <li
                                    className="ring-1 ring-brand-navy text-brand-navy rounded-md py-1 px-4 text-sm whitespace-nowrap"
                                    style={{
                                        cursor: disabled ? "not-allowed" : "pointer",
                                        backgroundColor: selected
                                            ? "var(--choice-on-bg)"
                                            : disabled
                                                ? "rgb(var(--gray-200))"
                                                : "var(--choice-bg)",
                                        color: selected
                                            ? "var(--choice-on-text)"
                                            : disabled
                                                ? "rgb(var(--gray-500))"
                                                : "var(--choice-text)",
                                        boxShadow: disabled ? "none" : "",

                                    }}
                                    key={choice.description}
                                    onClick={clickHandler}
                                >
                                    {choice.description}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ))}
            {canShowSelection ? (
                <>
                    <p className="font-display text-3xl font-bold text-brand-leaf-ink dark:text-brand-gold">
                        {priceLabel(amount)}
                    </p>
                    <Add
                        key={selectedVariant?._id ?? JSON.stringify(selectedOptions)}
                        productId={productId}
                        variantId={selectedVariant?._id}
                        choices={managed ? undefined : selectedOptions}
                        price={amount}
                        stockNumber={managed
                            ? selectedVariant?.stock?.quantity ?? (selectedVariant?.stock?.inStock ? 9999 : 0)
                            : stockNumber}
                    />
                </>
            ) : (
                <div>
                    {openingPrice !== null && (
                        <p className="font-display text-3xl font-bold text-brand-leaf-ink dark:text-brand-gold">
                            {priceVaries ? "From " : ""}{priceLabel(openingPrice)}
                        </p>
                    )}
                    <p>{openingInStock ? "In stock" : "Out of stock"}</p>
                    <p>{hasPrice ? "Choose options to see the price." : QUOTE_PRICE_LABEL}</p>
                </div>
            )}
        </div>
    );
};

export default CustomizeProducts;
