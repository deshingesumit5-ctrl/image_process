import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import { useFocusEffect } from '@react-navigation/native';
import { api, fetchAllCategories, fetchAllProducts, resolveMediaUrl } from '../api';
import { useAuth } from '../auth';
import {
  matchesCategoryQuery,
  matchesProductQuery,
} from '../components/CatalogSearchModal';
import ImagePreviewModal from '../components/ImagePreviewModal';
import ToastBanner from '../components/ToastBanner';
import { COLORS, FONT_FAMILY, RADII, SHADOWS, useResponsive } from '../theme';
import {
  ActionBar,
  EmptyState,
  PageContainer,
  PillButton,
  ProductCard,
} from '../components/ui';

export default function ProductsScreen({ route, navigation }) {
  const { token } = useAuth();
  const category = route.params?.category;
  const sub = route.params?.sub;
  const routeQuery = route.params?.q ?? '';
  const [searchQuery, setSearchQuery] = useState(routeQuery);
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [selected, setSelected] = useState({});
  const [toast, setToast] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);
  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState('');
  const [renameBusy, setRenameBusy] = useState(false);
  const { productCols, contentWidth } = useResponsive();

  const showToast = (message, type = 'success') => {
    setToast({ message, type, key: Date.now() });
  };

  useEffect(() => {
    setSearchQuery(routeQuery || '');
  }, [routeQuery]);

  const trimmedQuery = searchQuery.trim();

  const visibleItems = useMemo(
    () => (trimmedQuery ? items.filter((p) => matchesProductQuery(p, trimmedQuery)) : items),
    [items, trimmedQuery]
  );

  const matchingCategories = useMemo(() => {
    if (!trimmedQuery || category || sub) return [];
    return categories.filter((c) => matchesCategoryQuery(c, trimmedQuery));
  }, [categories, trimmedQuery, category, sub]);

  React.useEffect(() => {
    const title = sub?.name || category?.name || (trimmedQuery ? `Search: ${trimmedQuery}` : 'Products');
    navigation.setOptions({
      title,
      headerSubtitle: `${visibleItems.length} Products`,
    });
  }, [navigation, sub, category, trimmedQuery, visibleItems.length]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const params = { q: '' };
      if (category) params.category_id = category.id;
      if (sub) params.sub_category_id = sub.id;
      Promise.allSettled([
        fetchAllProducts(token, params),
        !category && !sub ? fetchAllCategories(token) : Promise.resolve([]),
      ]).then(([prodRes, catRes]) => {
        if (!active) return;
        if (prodRes.status === 'fulfilled') {
          setItems(prodRes.value);
        }
        if (catRes.status === 'fulfilled') {
          setCategories(catRes.value);
        }
      });
      return () => {
        active = false;
      };
    }, [token, category, sub])
  );

  const toggle = (id) => setSelected((s) => ({ ...s, [id]: !s[id] }));
  const selectAll = () => {
    const next = {};
    visibleItems.forEach((p) => {
      next[p.id] = true;
    });
    setSelected(next);
  };

  const add = async () => {
    const chosen = items.filter((p) => selected[p.id]);
    if (!chosen.length) {
      showToast('Select products first', 'error');
      return;
    }
    try {
      await api.addShortlist(
        token,
        chosen.map((p) => ({ product_id: p.id, product_image_id: p.images?.[0]?.id }))
      );
      showToast('Added to shortlist');
    } catch (e) {
      showToast(e?.message || 'Could not add to shortlist', 'error');
    }
  };

  const openRename = (product) => {
    setRenameTarget(product);
    setRenameValue(product?.name || '');
    setRenameError('');
  };

  const closeRename = () => {
    if (renameBusy) return;
    setRenameTarget(null);
    setRenameValue('');
    setRenameError('');
  };

  const submitRename = async () => {
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError('Product name is required.');
      return;
    }
    try {
      setRenameBusy(true);
      setRenameError('');
      const res = await api.renameProduct(token, renameTarget.id, trimmed);
      const updated = res?.data;
      setItems((prev) =>
        prev.map((row) =>
          row.id === renameTarget.id
            ? { ...row, ...(updated || {}), name: updated?.name || trimmed }
            : row
        )
      );
      setRenameTarget(null);
      setRenameValue('');
      showToast('Product renamed');
    } catch (e) {
      setRenameError(e?.message || 'Could not rename product.');
    } finally {
      setRenameBusy(false);
    }
  };

  const openView = (product) => {
    const uri = resolveMediaUrl(
      product?.images?.[0]?.url || product?.images?.[0]?.original_url
    );
    if (!uri) {
      showToast('No image available for this product.', 'error');
      return;
    }
    setPreviewItem({
      uri,
      title: product?.name || product?.design_number || 'Product Image',
    });
  };

  const selectedCount = items.filter((p) => selected[p.id]).length;
  const allSelected = visibleItems.length > 0 && visibleItems.every((p) => selected[p.id]);
  const gap = 12;
  const cardWidth = Math.floor((contentWidth - gap * (productCols - 1)) / productCols);

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ToastBanner toast={toast} onHide={() => setToast(null)} />
      <PageContainer bottomPad={170}>
        {/* Inline Search Bar */}
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            returnKeyType="search"
            placeholder="Search products, categories, design no..."
            placeholderTextColor={COLORS.textLight}
            style={styles.searchInput}
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {matchingCategories.length > 0 ? (
          <View style={styles.matchedCatBox}>
            <Text style={styles.matchedCatTitle}>
              Matching Categories ({matchingCategories.length})
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {matchingCategories.map((cat) => (
                <Pressable
                  key={`cat-match-${cat.id}`}
                  onPress={() => navigation.navigate('SubCategories', { category: cat })}
                  style={styles.matchedCatChip}
                >
                  <Ionicons name="grid-outline" size={14} color={COLORS.primaryText} />
                  <Text style={styles.matchedCatChipText}>{cat.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Select All bar */}
        <View style={styles.toolbar}>
          <Pressable onPress={selectAll} style={styles.selectAllBtn}>
            <View
              style={[
                styles.checkBox,
                allSelected ? styles.checkBoxOn : styles.checkBoxOff,
              ]}
            >
              {allSelected ? (
                <Ionicons name="checkmark" size={14} color="#FFFFFF" />
              ) : null}
            </View>
            <Text style={styles.selectAllText}>Select All</Text>
          </Pressable>
          <Text style={styles.countText}>{visibleItems.length} Products</Text>
        </View>

        {visibleItems.length === 0 ? (
          <EmptyState
            icon="shirt-outline"
            title="No products found"
            subtitle="Try another category or search term."
          />
        ) : (
          <View style={[styles.grid, { gap }]}>
            {visibleItems.map((p) => (
              <ProductCard
                key={p.id}
                name={p.name}
                designNumber={p.design_number}
                productCode={p.product_code}
                imageCount={(p.images || []).length}
                imageUrl={p.images?.[0]?.url}
                selected={Boolean(selected[p.id])}
                width={cardWidth}
                onPress={() => toggle(p.id)}
                onLongPress={() => navigation.navigate('ProductDetail', { id: p.id, product: p })}
                onDetailPress={() => navigation.navigate('ProductDetail', { id: p.id, product: p })}
                onRenamePress={() => openRename(p)}
                onViewPress={() => openView(p)}
              />
            ))}
          </View>
        )}
      </PageContainer>

      <ActionBar>
        <Text style={styles.selectedCountText}>{selectedCount} Selected</Text>
        <PillButton
          label="Add to Shortlist"
          icon="heart-outline"
          onPress={add}
          compact
          style={{ flex: 1, maxWidth: 260 }}
        />
      </ActionBar>

      <ImagePreviewModal
        visible={Boolean(previewItem)}
        uri={previewItem?.uri}
        title={previewItem?.title}
        onClose={() => setPreviewItem(null)}
      />

      <Modal
        visible={Boolean(renameTarget)}
        transparent
        animationType="fade"
        onRequestClose={closeRename}
      >
        <Pressable style={styles.modalOverlay} onPress={closeRename}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Rename Product</Text>
              <Pressable onPress={closeRename} style={styles.modalCloseBtn} hitSlop={8}>
                <Ionicons name="close" size={20} color={COLORS.textMuted} />
              </Pressable>
            </View>
            <Text style={styles.modalLabel}>Product Name</Text>
            <TextInput
              value={renameValue}
              onChangeText={setRenameValue}
              onSubmitEditing={submitRename}
              returnKeyType="done"
              placeholder="Enter product name"
              placeholderTextColor={COLORS.textLight}
              autoFocus
              style={styles.modalInput}
            />
            {renameError ? <Text style={styles.modalError}>{renameError}</Text> : null}
            <View style={styles.modalActions}>
              <Pressable onPress={closeRename} disabled={renameBusy} style={styles.modalCancelBtn}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable onPress={submitRename} disabled={renameBusy} style={styles.modalSaveBtn}>
                <Text style={styles.modalSaveText}>
                  {renameBusy ? 'Saving...' : 'Save Name'}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    height: 44,
    marginBottom: 12,
    ...SHADOWS.soft,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textBody,
    fontFamily: FONT_FAMILY,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null),
  },
  matchedCatBox: {
    marginBottom: 12,
    gap: 6,
  },
  matchedCatTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryText,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    fontFamily: FONT_FAMILY,
  },
  matchedCatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  matchedCatChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryText,
    fontFamily: FONT_FAMILY,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  selectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingRight: 10,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxOff: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
  },
  checkBoxOn: {
    backgroundColor: COLORS.primary,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  selectAllText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textDark,
    fontFamily: FONT_FAMILY,
  },
  countText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
    fontFamily: FONT_FAMILY,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  actionBar: {
    bottom: 76,
  },
  selectedCountText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryText,
    fontFamily: FONT_FAMILY,
    paddingLeft: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 42, 29, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.card,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
    ...SHADOWS.floating,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textDark,
    fontFamily: FONT_FAMILY,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textDark,
    marginBottom: 6,
    fontFamily: FONT_FAMILY,
  },
  modalInput: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: COLORS.textBody,
    fontFamily: FONT_FAMILY,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null),
  },
  modalError: {
    color: COLORS.danger,
    fontSize: 13,
    marginTop: 8,
    fontFamily: FONT_FAMILY,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 16,
  },
  modalCancelBtn: {
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.pill,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  modalCancelText: {
    color: COLORS.textDark,
    fontSize: 14,
    fontWeight: '600',
    fontFamily: FONT_FAMILY,
  },
  modalSaveBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADII.pill,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  modalSaveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT_FAMILY,
  },
});
