import { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Moon,
  Search,
  Smartphone,
  Sun,
  X,
} from 'lucide-react-native';
import {
  HELP_CATEGORIES,
  filterHelpArticles,
  type HelpArticle,
  type HelpCategory,
} from '@wallwishes/help-docs';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3Chip } from '@/components/ui/M3Chip';
import { M3IconButton } from '@/components/ui/M3IconButton';
import { M3TextField } from '@/components/ui/M3TextField';

export default function HelpScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette, preference, cyclePreference } = useAppTheme();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<HelpCategory | 'all'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    'getting-started': true,
    'mobile-companion': true,
  });

  const articles = useMemo(
    () => filterHelpArticles(query, category),
    [query, category]
  );

  const ThemeIcon =
    preference === 'light' ? Sun : preference === 'dark' ? Moon : Smartphone;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const toggleArticle = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const hasSearch = query.trim().length > 0;

  return (
    <View style={[styles.flex, { backgroundColor: palette.surface }]}>
      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 14) + 6,
            borderBottomColor: palette.outlineVariant,
            backgroundColor: palette.surface,
          },
        ]}
      >
        <View style={styles.topLeft}>
          <M3IconButton
            accessibilityLabel="Back"
            onPress={handleBack}
            icon={<ArrowLeft size={20} color={palette.onSurface} />}
          />
          <Text
            style={[
              styles.headerTitle,
              { color: palette.onSurface, fontFamily: FONTS.brandBold },
            ]}
          >
            Help & Guide
          </Text>
        </View>

        <M3IconButton
          accessibilityLabel={`Theme: ${preference} (tap to cycle)`}
          variant="outlined"
          onPress={cyclePreference}
          icon={<ThemeIcon size={18} color={palette.onSurface} />}
        />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 16 },
        ]}
      >
        <View style={styles.container}>
          {/* Search & Category Filter */}
          <View style={styles.filterBlock}>
            <M3TextField
              placeholder="Search features, offline cache, QR pairing, PIN lock…"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
              rightAccessory={
                query ? (
                  <M3IconButton
                    accessibilityLabel="Clear search"
                    size={32}
                    onPress={() => setQuery('')}
                    icon={<X size={16} color={palette.onSurfaceVariant} />}
                  />
                ) : (
                  <Search size={17} color={palette.onSurfaceVariant} />
                )
              }
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              <M3Chip
                label="All"
                selected={category === 'all'}
                onPress={() => setCategory('all')}
              />
              {HELP_CATEGORIES.map((cat) => (
                <M3Chip
                  key={cat.id}
                  label={cat.label}
                  selected={category === cat.id}
                  onPress={() => setCategory(cat.id)}
                />
              ))}
            </ScrollView>
          </View>

          {articles.length === 0 ? (
            <M3Card style={styles.emptyCard}>
              <Text
                style={[
                  styles.emptyText,
                  { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                ]}
              >
                No help articles matched “{query.trim()}”. Try clearing the search or switching category.
              </Text>
              <M3Button
                title="Reset Filters"
                size="sm"
                variant="tonal"
                onPress={() => {
                  setQuery('');
                  setCategory('all');
                }}
              />
            </M3Card>
          ) : (
            <View style={styles.articleList}>
              {articles.map((article) => (
                <HelpArticleCard
                  key={article.id}
                  article={article}
                  expanded={hasSearch || Boolean(expandedIds[article.id])}
                  onToggle={() => toggleArticle(article.id)}
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function HelpArticleCard({
  article,
  expanded,
  onToggle,
}: {
  article: HelpArticle;
  expanded: boolean;
  onToggle: () => void;
}) {
  const { palette } = useAppTheme();
  const categoryLabel =
    HELP_CATEGORIES.find((cat) => cat.id === article.category)?.label ?? 'Guide';

  return (
    <M3Card style={styles.articleCard}>
      <Pressable
        onPress={onToggle}
        style={styles.articleHeader}
        accessibilityRole="button"
        accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} ${article.title}`}
      >
        <View style={styles.articleHeaderText}>
          <View style={styles.eyebrowRow}>
            <BookOpen size={13} color={palette.primary} />
            <Text
              style={[
                styles.eyebrowText,
                { color: palette.primary, fontFamily: FONTS.bodyBold },
              ]}
            >
              {categoryLabel.toUpperCase()}
            </Text>
          </View>
          <Text
            style={[
              styles.articleTitle,
              { color: palette.onSurface, fontFamily: FONTS.brandBold },
            ]}
          >
            {article.title}
          </Text>
          <Text
            style={[
              styles.articleSummary,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
            ]}
          >
            {article.summary}
          </Text>
        </View>
        {expanded ? (
          <ChevronUp size={20} color={palette.onSurfaceVariant} />
        ) : (
          <ChevronDown size={20} color={palette.onSurfaceVariant} />
        )}
      </Pressable>

      {expanded ? (
        <View
          style={[
            styles.sectionsWrap,
            { borderTopColor: palette.outlineVariant },
          ]}
        >
          {article.sections.map((section) => (
            <View key={section.heading} style={styles.sectionBlock}>
              <Text
                style={[
                  styles.sectionHeading,
                  { color: palette.onSurface, fontFamily: FONTS.brandBold },
                ]}
              >
                {section.heading}
              </Text>
              <View style={styles.bulletList}>
                {section.bullets.map((bullet) => (
                  <View key={bullet} style={styles.bulletRow}>
                    <Text
                      style={[
                        styles.bulletDot,
                        { color: palette.primary, fontFamily: FONTS.bodyBold },
                      ]}
                    >
                      •
                    </Text>
                    <Text
                      style={[
                        styles.bulletText,
                        { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                      ]}
                    >
                      {bullet}
                    </Text>
                  </View>
                ))}
              </View>
              {section.note ? (
                <View
                  style={[
                    styles.noteBox,
                    { backgroundColor: palette.secondaryContainer },
                  ]}
                >
                  <AlertCircle size={15} color={palette.onSecondaryContainer} />
                  <Text
                    style={[
                      styles.noteText,
                      { color: palette.onSecondaryContainer, fontFamily: FONTS.bodyMedium },
                    ]}
                  >
                    {section.note}
                  </Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </M3Card>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  headerTitle: {
    fontSize: 19,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: 640,
    gap: 14,
  },
  filterBlock: {
    gap: 10,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 8,
  },
  emptyCard: {
    alignItems: 'center',
    gap: 12,
    padding: 22,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  articleList: {
    gap: 12,
  },
  articleCard: {
    gap: 14,
    padding: 18,
  },
  articleHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  articleHeaderText: {
    flex: 1,
    gap: 4,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  eyebrowText: {
    fontSize: 11,
    letterSpacing: 0.7,
  },
  articleTitle: {
    fontSize: 18,
  },
  articleSummary: {
    fontSize: 13,
    lineHeight: 19,
  },
  sectionsWrap: {
    borderTopWidth: 1,
    paddingTop: 14,
    gap: 16,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeading: {
    fontSize: 14,
  },
  bulletList: {
    gap: 6,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletDot: {
    fontSize: 14,
    lineHeight: 20,
  },
  bulletText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 14,
    padding: 12,
    marginTop: 2,
  },
  noteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
});
