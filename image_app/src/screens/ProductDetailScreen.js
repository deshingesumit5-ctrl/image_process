import React, { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { api, resolveMediaUrl } from '../api';
import { useAuth } from '../auth';
import { COLORS, FONT_FAMILY, RADII, useResponsive } from '../theme';
import { Card, PageContainer, PillButton } from '../components/ui';

export default function ProductDetailScreen({ route, navigation }) {
  const { token } = useAuth();
  const id = route.params?.id;
  const [product, setProduct] = useState(route.params?.product || null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const { isDesktop } = useResponsive();

  useEffect(() => {
    setActiveImageIdx(0);
    api
      .product(token, id)
      .then((r) => setProduct(r?.data || r))
      .catch(() => {});
  }, [id, token]);

  if (!product) return null;

  const images = Array.isArray(product.images) ? product.images : [];
  const safeIdx = images.length
    ? Math.min(activeImageIdx, images.length - 1)
    : 0;
  const activeImageUrl = resolveMediaUrl(
    images[safeIdx]?.url || images[safeIdx]?.original_url
  );

  const colorsList =
    Array.isArray(product.colors) && product.colors.length
      ? product.colors
      : String(product.colour || product.color || '')
          .split(/[,|/]/)
          .map((c) => c.trim())
          .filter(Boolean);

  const productCode =
    product.product_code || `PRD-${String(product.id || 1).padStart(4, '0')}`;

  const add = async () => {
    await api.addShortlist(token, [
      {
        product_id: product.id,
        product_image_id: images[safeIdx]?.id || images[0]?.id,
      },
    ]);
    navigation.navigate('Shortlist');
  };

  return (
    <PageContainer>
      <View style={[isDesktop && styles.desktopLayout]}>
        <View style={[isDesktop && { flex: 1 }, { marginBottom: 16 }]}>
          <Card style={styles.imageCard} padded={false}>
            {activeImageUrl ? (
              <Image
                source={{ uri: activeImageUrl }}
                style={styles.heroImage}
                resizeMode="contain"
              />
            ) : (
              <View style={styles.placeholder}>
                <Ionicons
                  name="shirt-outline"
                  size={56}
                  color={COLORS.primary}
                />
              </View>
            )}
            {images.length > 1 ? (
              <View style={styles.imageCountBadge}>
                <Ionicons name="images-outline" size={13} color="#FFFFFF" />
                <Text style={styles.imageCountText}>
                  {safeIdx + 1} / {images.length} Images
                </Text>
              </View>
            ) : null}
          </Card>

          {images.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.thumbStrip}
            >
              {images.map((im, idx) => {
                const u = resolveMediaUrl(im?.url || im?.original_url);
                const active = idx === safeIdx;
                return (
                  <Pressable
                    key={im?.id || String(idx)}
                    onPress={() => setActiveImageIdx(idx)}
                    style={[styles.thumbBox, active && styles.thumbBoxActive]}
                  >
                    <Image
                      source={{ uri: u }}
                      style={styles.thumbImg}
                      resizeMode="cover"
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
        </View>

        <Card style={[styles.infoCard, isDesktop && { flex: 1.1 }]}>
          <View style={styles.badgesRow}>
            {product.category?.name || product.sub_category?.name ? (
              <View style={styles.groupBadge}>
                <Text style={styles.groupBadgeText}>
                  {[product.category?.name, product.sub_category?.name]
                    .filter(Boolean)
                    .join(' / ')}
                </Text>
              </View>
            ) : null}
            <View style={styles.codeBadge}>
              <Text style={styles.codeBadgeText}>Code: {productCode}</Text>
            </View>
          </View>

          <Text style={styles.title}>{product.name}</Text>
          <Text style={styles.meta}>
            Product Code: {productCode}
            {product.design_number ? ` · Design ${product.design_number}` : ''}
            {product.barcode ? ` · Barcode ${product.barcode}` : ''}
          </Text>

          {colorsList.length > 0 ? (
            <View style={styles.colorsBox}>
              <Text style={styles.sizesHeading}>
                Available Colors ({colorsList.length})
              </Text>
              <View style={styles.colorChipsWrap}>
                {colorsList.map((col, idx) => (
                  <View key={`${col}-${idx}`} style={styles.colorChip}>
                    <Ionicons
                      name="color-palette-outline"
                      size={14}
                      color={COLORS.primaryText}
                    />
                    <Text style={styles.colorChipText}>{col}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {(product.sizes || []).length > 0 ? (
            <View style={styles.sizesBox}>
              <Text style={styles.sizesHeading}>Available Sizes & Rates</Text>
              {(product.sizes || []).map((s, idx) => (
                <View
                  key={s.id || idx}
                  style={[styles.sizeRow, idx > 0 && styles.sizeRowBorder]}
                >
                  <Text style={styles.sizeLabel}>{s.size}</Text>
                  <Text style={styles.sizeRate}>₹{s.rate}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <PillButton
            label="Add to Shortlist"
            icon="heart-outline"
            onPress={add}
            style={{ marginTop: 18 }}
          />
        </Card>
      </View>
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  desktopLayout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 20,
  },
  imageCard: {
    overflow: 'hidden',
    backgroundColor: COLORS.surfaceMuted,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: 360,
  },
  placeholder: {
    width: '100%',
    height: 300,
    backgroundColor: COLORS.tileGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageCountBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 42, 29, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  imageCountText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: FONT_FAMILY,
  },
  thumbStrip: {
    gap: 10,
    paddingTop: 10,
    paddingBottom: 4,
  },
  thumbBox: {
    width: 68,
    height: 76,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  thumbBoxActive: {
    borderColor: COLORS.primary,
    borderWidth: 2.5,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  infoCard: {
    padding: 20,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  groupBadge: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  groupBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryText,
    fontFamily: FONT_FAMILY,
  },
  codeBadge: {
    backgroundColor: '#EEF2FF',
    borderWidth: 1,
    borderColor: '#C7D2FE',
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  codeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3730A3',
    fontFamily: FONT_FAMILY,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textDark,
    fontFamily: FONT_FAMILY,
  },
  meta: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 4,
    fontFamily: FONT_FAMILY,
  },
  colorsBox: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.bg,
    overflow: 'hidden',
  },
  colorChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
  },
  colorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  colorChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textDark,
    fontFamily: FONT_FAMILY,
  },
  sizesBox: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.bg,
    overflow: 'hidden',
  },
  sizesHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.surfaceMuted,
    fontFamily: FONT_FAMILY,
  },
  sizeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sizeRowBorder: {
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  sizeLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textDark,
    fontFamily: FONT_FAMILY,
  },
  sizeRate: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryText,
    fontFamily: FONT_FAMILY,
  },
});
