import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBanner } from '../components';
import { toApiFailure, type ApiFailure } from '../services/api';
import { groupSuppliersByCategory, listSuppliers } from '../services/supplierService';
import { colors, elevation, layout, radius, spacing, typography } from '../theme';
import type { Supplier } from '../types';

interface SuppliersScreenProps {
  navigation: { goBack: () => void };
}

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function SuppliersScreen({ navigation }: SuppliersScreenProps): React.JSX.Element {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const requestId = useRef(0);

  const load = useCallback(async (refresh = false) => {
    const id = ++requestId.current;
    if (refresh) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await listSuppliers();
      if (id !== requestId.current) return;
      setSuppliers(data);
      setFailure(null);
    } catch (error) {
      if (id === requestId.current) setFailure(toApiFailure(error, 'Não foi possível carregar os fornecedores.'));
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        requestId.current += 1;
      };
    }, [load]),
  );

  const reload = useCallback(() => {
    void load(true);
  }, [load]);

  const sections = useMemo(() => {
    const term = normalize(query.trim());
    const filtered = term
      ? suppliers.filter((supplier) => normalize(`${supplier.name} ${supplier.category}`).includes(term))
      : suppliers;
    return groupSuppliersByCategory(filtered);
  }, [suppliers, query]);

  async function openExternal(url: string, fallbackMessage: string): Promise<void> {
    setLinkError(null);
    try {
      await Linking.openURL(url);
    } catch {
      setLinkError(fallbackMessage);
    }
  }

  function handleCall(phone: string): void {
    const cleanPhone = phone.replace(/[^0-9+]/g, '');
    if (!cleanPhone) {
      setLinkError('Número de telefone inválido para discagem.');
      return;
    }
    void openExternal(`tel:${cleanPhone}`, 'Não foi possível abrir o discador deste aparelho.');
  }

  function handleEmail(email: string): void {
    const cleanEmail = email.trim();
    if (!cleanEmail || /\s/.test(cleanEmail)) {
      setLinkError('Endereço de e-mail inválido.');
      return;
    }
    void openExternal(`mailto:${cleanEmail}`, 'Nenhum aplicativo de e-mail disponível neste aparelho.');
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.hero}>
        <View style={styles.topRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Voltar para início"
            style={styles.back}
          >
            <Ionicons name="arrow-back" size={spacing.xxl} color={colors.textOnBrand} />
          </Pressable>
          <Text style={styles.overline}>SERVIÇOS E MANUTENÇÃO</Text>
          <View style={styles.heroIcon}>
            <Ionicons name="construct-outline" size={spacing.xl} color={colors.accent} />
          </View>
        </View>
        <Text accessibilityRole="header" style={styles.heroTitle}>
          Fornecedores
        </Text>
        <Text style={styles.heroCaption}>Contatos úteis de prestadores cadastrados pelo condomínio.</Text>
        <View style={styles.heroFooter}>
          <Text style={styles.heroMeta}>{loading ? 'Carregando…' : `${suppliers.length} no total`}</Text>
        </View>
      </View>

      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {section.title}
          </Text>
        )}
        keyExtractor={(supplier) => supplier.id}
        style={styles.list}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.brand} colors={[colors.brand]} />
        }
        ListHeaderComponent={
          <View style={styles.controls}>
            <View style={styles.search}>
              <Ionicons name="search-outline" size={spacing.xl} color={colors.textSecondary} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Buscar por nome ou categoria"
                accessibilityLabel="Buscar fornecedores por nome ou categoria"
                placeholderTextColor={colors.textSecondary}
                style={styles.searchInput}
                returnKeyType="search"
              />
              {query ? (
                <Pressable
                  onPress={() => setQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Limpar busca"
                  style={styles.clear}
                >
                  <Ionicons name="close-circle" size={spacing.xl} color={colors.textSecondary} />
                </Pressable>
              ) : null}
            </View>
            {failure && (
              <StatusBanner
                tone="error"
                title="Não foi possível atualizar"
                message={failure.message}
                actionLabel="Tentar novamente"
                onAction={reload}
              />
            )}
            {linkError && (
              <StatusBanner
                tone="error"
                title="Não foi possível abrir o contato"
                message={linkError}
                actionLabel="Fechar"
                onAction={() => setLinkError(null)}
              />
            )}
            <View style={styles.sectionRow}>
              <Text style={styles.sectionLabel}>LISTA POR CATEGORIA</Text>
              <Pressable
                onPress={reload}
                accessibilityRole="button"
                accessibilityLabel="Atualizar fornecedores"
                style={styles.clear}
              >
                <Ionicons name="refresh-outline" size={spacing.xl} color={colors.textSecondary} />
              </Pressable>
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.brand} accessibilityLabel="Carregando fornecedores" />
          ) : !failure ? (
            <View style={styles.empty}>
              <Ionicons name="construct-outline" size={spacing.huge} color={colors.accent} />
              <Text style={styles.cardTitle}>
                {query ? 'Nenhum fornecedor encontrado' : 'Nenhum fornecedor cadastrado'}
              </Text>
              <Text style={styles.emptyText}>
                {query ? 'Experimente outro nome ou categoria.' : 'Os fornecedores ativos do condomínio aparecerão aqui.'}
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <View style={[styles.card, elevation.card]}>
            <View style={styles.cardTop}>
              <View style={styles.badge}>
                <Ionicons name="construct-outline" size={spacing.lg} color={colors.textSecondary} />
                <Text style={styles.badgeText}>{item.category}</Text>
              </View>
            </View>
            <Text style={styles.cardTitle}>{item.name}</Text>
            {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
            <View style={styles.actions}>
              <Pressable
                onPress={() => handleCall(item.phone)}
                accessibilityRole="button"
                accessibilityLabel={`Ligar para ${item.name}, telefone ${item.phone}`}
                style={({ pressed }) => [styles.contactRow, pressed && styles.pressed]}
              >
                <Ionicons name="call-outline" size={spacing.lg} color={colors.brand} />
                <Text style={styles.contactText}>{item.phone}</Text>
                <Ionicons name="open-outline" size={spacing.md} color={colors.textMuted} />
              </Pressable>
              {item.email ? (
                <Pressable
                  onPress={() => handleEmail(item.email!)}
                  accessibilityRole="button"
                  accessibilityLabel={`Enviar e-mail para ${item.name}, ${item.email}`}
                  style={({ pressed }) => [styles.contactRow, pressed && styles.pressed]}
                >
                  <Ionicons name="mail-outline" size={spacing.lg} color={colors.brand} />
                  <Text style={styles.contactText} numberOfLines={1}>
                    {item.email}
                  </Text>
                  <Ionicons name="open-outline" size={spacing.md} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brand },
  hero: { paddingHorizontal: layout.screenPadding, paddingBottom: spacing.xxl, gap: spacing.sm },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  back: { minWidth: layout.minTouchTarget, minHeight: layout.minTouchTarget, justifyContent: 'center' },
  overline: { ...typography.overline, color: colors.textOnBrandMuted },
  heroIcon: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.brandSoft },
  heroTitle: { ...typography.display, color: colors.textOnBrand },
  heroCaption: { ...typography.body, color: colors.textOnBrandMuted },
  heroFooter: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.md },
  heroMeta: { ...typography.label, color: colors.textOnBrandMuted },
  list: { flex: 1, backgroundColor: colors.background },
  listContent: { padding: layout.screenPadding, paddingBottom: spacing.huge, gap: spacing.md },
  controls: { gap: spacing.lg },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: layout.minTouchTarget + spacing.sm,
    ...typography.body,
    color: colors.textPrimary,
  },
  clear: { width: layout.minTouchTarget, height: layout.minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { ...typography.subtitle, color: colors.textPrimary, paddingVertical: spacing.md },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionLabel: { ...typography.overline, color: colors.textSecondary },
  card: {
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceMuted,
  },
  badgeText: { ...typography.labelSmall, color: colors.textSecondary },
  cardTitle: { ...typography.subtitle, color: colors.textPrimary },
  notes: { ...typography.body, color: colors.textSecondary },
  actions: {
    gap: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
  },
  contactRow: {
    minHeight: layout.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  contactText: { flex: 1, ...typography.label, color: colors.brand },
  empty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.huge },
  emptyText: { ...typography.body, color: colors.textSecondary, textAlign: 'center' },
});
