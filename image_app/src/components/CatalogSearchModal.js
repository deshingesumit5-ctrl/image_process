import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  enrichCategoriesWithProducts,
  fetchAllCategories,
  fetchAllProducts,
  resolveMediaUrl,
} from '../api';
import { useAuth } from '../auth';
import { COLORS, FONT_FAMILY, RADII, SHADOWS } from '../theme';

export function matchesProductQuery(product, rawQuery) {
  const term = String(rawQuery || '').trim().toLowerCase();
  if (!term) return true;
  const haystacks = [
    product?.name,
    product?.design_number,
    product?.product_code,
    product?.barcode,
    product?.colour,
    product?.category?.name,
    product?.sub_category?.name,
    ...(Array.isArray(product?.colors) ? product.colors : []),
    ...(Array.isArray(product?.sizes) ? product.sizes.map((s) => s?.size) : []),
  ];
  return haystacks.some((val) => String(val || '').toLowerCase().includes(term));
}

export function matchesCategoryQuery(category, rawQuery) {
  const term = String(rawQuery || '').trim().toLowerCase();
  if (!term) return true;
  return String(category?.name || '').toLowerCase().includes(term);
}

export default function CatalogSearchModal({
  visible,
  initialQuery = '',
  onClose,
  onSelectCategory,
  onSelectProduct,
  onSubmitQuery,
}) {
  const { token } = useAuth();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);

  useEffect(() => {
    if (!visible) return;
    setQuery(initialQuery || '');
    if (!token) return;
    let active = true;
    setLoading(true);
    Promise.allSettled([fetchAllCategories(token), fetchAllProducts(token)])
      .then(([catRes, prodRes]) => {
        if (!active) return;
        const rawCats = catRes.status === 'fulfilled' ? catRes.value : [];
        const rawProds = prodRes.status === 'fulfilled' ? prodRes.value : [];
        setCategories(enrichCategoriesWithProducts(rawCats, rawProds));
        setProducts(rawProds);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [visible, token, initialQuery]);

  const trimmed = query.trim();

  const matchingCategories = useMemo(
    () => categories.filter((c) => matchesCategoryQuery(c, trimmed)),
    [categories, trimmed]
  );

  const matchingProducts = useMemo(
    () => products.filter((p) => matchesProductQuery(p, trimmed)),
    [products, trimmed]
  );

  const handleSubmit = () => {
    if (onSubmitQuery) {
      onSubmitQuery(trimmed);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 12) + 8 },
        ]}
      >
        <View style={styles.sheet}>
          {/* Search Input Row */}
          <View style={styles.searchHeader}>
            <View style={styles.inputBox}>
              <Ionicons name="search-outline" size={19} color={COLORS.primary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={handleSubmit}
                returnKeyType="search"
                autoFocus
                placeholder="Search products, categories, design no..."
                placeholderTextColor={COLORS.textLight}
                style={styles.input}
              />
              {query.length > 0 ? (
                <Pressable onPress={() => setQuery('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
                </Pressable>
              ) : null}
            </View>
            <Pressable
              onPress={handleSubmit}
              style={({ pressed }) => [styles.searchBtn, pressed && { opacity: 0.88 }]}
            >
              <Text style={styles.searchBtnText}>Search</Text>
            </Pressable>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <Ionicons name="close" size={20} color={COLORS.textDark} />
            </Pressable>
          </View>

          {loading && categories.length === 0 && products.length === 0 ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color={COLORS.primary} />
              <Text style={styles.loadingText}>Loading catalog...</Text>
            </View>
          ) : (
            <ScrollView
              style={styles.resultsScroll}
              contentContainerStyle={{ paddingBottom: 16 }}
              keyboardShouldPersistTaps="handled"
            >
              {/* Matching Categories */}
              {matchingCategories.length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionLabel}>
                    Categories ({matchingCategories.length})
                  </Text>
                  <View style={styles.catList}>
                    {matchingCategories.slice(0, 12).map((cat) => {
                      const thumb = resolveMediaUrl(
                        cat.resolved_thumbnail ||
                          cat.thumbnail_url ||
                          cat.image_url ||
                          cat.image_path
                      );
                      return (
                        <Pressable
                          key={`cat-${cat.id}`}
                          onPress={() => onSelectCategory?.(cat)}
                          style={({ pressed }) => [
                            styles.resultRow,
                            pressed && styles.resultRowPressed,
                          ]}
                        >
                          <View style={styles.thumbWrap}>
                            {thumb ? (
                              <Image
                                source={{ uri: thumb }}
                                style={styles.thumbImg}
                                resizeMode="cover"
                              />
                            ) : (
                              <Ionicons
                                name="grid-outline"
                                size={18}
                                color={COLORS.primary}
                              />
                            )}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.rowTitle} numberOfLines={1}>
                              {cat.name}
                            </Text>
                            <Text style={styles.rowSub} numberOfLines={1}>
                              {cat.products_count !== undefined && cat.products_count !== null
                                ? `${cat.products_count} Products · Category`
                                : 'Category'}
                            </Text>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={COLORS.textMuted}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {/* Matching Products */}
              {matchingProducts.length > 0 ? (
                <View style={styles.section}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionLabel}>
                      Products ({matchingProducts.length})
                    </Text>
                    {trimmed ? (
                      <Pressable onPress={handleSubmit}>
                        <Text style={styles.viewAllLink}>View all in Products</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={styles.catList}>
                    {matchingProducts.slice(0, 20).map((prod) => {
                      const thumb = resolveMediaUrl(
                        prod.images?.[0]?.url || prod.images?.[0]?.original_url
                      );
                      const subMeta = [
                        prod.category?.name,
                        prod.sub_category?.name,
                        prod.product_code || prod.design_number,
                      ]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <Pressable
                          key={`prod-${prod.id}`}
                          onPress={() => onSelectProduct?.(prod)}
                          style={({ pressed }) => [
                            styles.resultRow,
                            pressed && styles.resultRowPressed,
                          ]}
                        >
                          <View style={styles.thumbWrap}>
                            {thumb ? (
                              <Image
                                source={{ uri: thumb }}
                                style={styles.thumbImg}
                                resizeMode="cover"
                              />
                            ) : (
                              <Ionicons
                                name="shirt-outline"
                                size={18}
                                color={COLORS.primary}
                              />
                            )}
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.rowTitle} numberOfLines={1}>
                              {prod.name}
                            </Text>
                            <Text style={styles.rowSub} numberOfLines={1}>
                              {subMeta || 'Product'}
                            </Text>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={COLORS.textMuted}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {matchingCategories.length === 0 && matchingProducts.length === 0 ? (
                <View style={styles.centerBox}>
                  <Ionicons name="search-outline" size={32} color={COLORS.textMuted} />
                  <Text style={styles.emptyTitle}>No matches found</Text>
                  <Text style={styles.loadingText}>
                    Try another product name, category, or design number.
                  </Text>
                </View>
              ) : null}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 42, 29, 0.45)',
    paddingHorizontal: 14,
    paddingBottom: 20,
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 720,
    maxHeight: '86%',
    backgroundColor: COLORS.card,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    ...SHADOWS.floating,
  },
  searchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1.5,
    borderColor: COLORS.primaryBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    height: 44,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textBody,
    fontFamily: FONT_FAMILY,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null),
  },
  searchBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONT_FAMILY,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultsScroll: {
    maxHeight: 520,
  },
  section: {
    marginTop: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: COLORS.primaryText,
    marginBottom: 6,
    fontFamily: FONT_FAMILY,
  },
  viewAllLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    fontFamily: FONT_FAMILY,
  },
  catList: {
    gap: 6,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    padding: 9,
  },
  resultRowPressed: {
    backgroundColor: COLORS.primaryLight,
  },
  thumbWrap: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textDark,
    fontFamily: FONT_FAMILY,
  },
  rowSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 1,
    fontFamily: FONT_FAMILY,
  },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textDark,
    fontFamily: FONT_FAMILY,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    fontFamily: FONT_FAMILY,
  },
});
