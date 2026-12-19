import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import {
  Check,
  Clock,
  Download,
  Pencil,
  Search,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react-native';
import { computeGoalProgress } from '@wallwishes/engagement';
import { countSessionPledges, isVisiblePledge, type PledgeRecord } from '@wallwishes/types';
import { M3Button } from '@/components/ui/M3Button';
import { M3Card } from '@/components/ui/M3Card';
import { M3Chip } from '@/components/ui/M3Chip';
import { M3Dialog } from '@/components/ui/M3Dialog';
import { M3IconButton } from '@/components/ui/M3IconButton';
import { M3TextField } from '@/components/ui/M3TextField';
import { SignatureSvg } from '@/components/ui/SignatureSvg';
import { FONTS, useAppTheme } from '@/context/ThemeContext';
import { useWallAdmin } from '@/context/WallAdminContext';

type VisibilityFilter = 'all' | 'pending' | 'visible' | 'hidden';

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString();
}

function ReviewContent({
  reviewText,
  rating,
  palette,
}: {
  reviewText?: string | null;
  rating?: number | null;
  palette: ReturnType<typeof useAppTheme>['palette'];
}) {
  return (
    <View
      accessible
      accessibilityLabel={`Review${rating == null ? '' : `, ${rating} out of 5 stars`}${reviewText ? `: ${reviewText}` : ''}`}
      style={[styles.reviewBox, { backgroundColor: palette.surfaceContainer }]}
    >
      {rating != null ? (
        <Text style={[styles.ratingText, { color: palette.primary, fontFamily: FONTS.bodyBold }]}>
          {'★'.repeat(Math.max(0, Math.min(5, Math.round(rating))))}{'☆'.repeat(5 - Math.max(0, Math.min(5, Math.round(rating))))} {rating}/5
        </Text>
      ) : null}
      <Text selectable style={[styles.reviewText, { color: palette.onSurface, fontFamily: FONTS.bodyRegular }]}>
        {reviewText || 'No written review'}
      </Text>
    </View>
  );
}

export function ModerationTab() {
  const { palette } = useAppTheme();
  const {
    session,
    pledges,
    toggleVisibility,
    moderatePledge,
    editPledgeDetails,
    spotlightPledge,
    deletePledge,
    downloadSignatureSvg,
  } = useWallAdmin();

  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<VisibilityFilter>('all');
  const [busyPledgeId, setBusyPledgeId] = useState<string | null>(null);

  const [editTarget, setEditTarget] = useState<PledgeRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editOrg, setEditOrg] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<PledgeRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const counts = useMemo(() => countSessionPledges(pledges), [pledges]);
  const pendingPledges = useMemo(
    () => pledges.filter((p) => p.moderation_status === 'pending'),
    [pledges]
  );

  const isReviewMode = session?.submission_type === 'textarea';
  const itemLabelPlural = isReviewMode ? 'reviews' : 'pledges';
  const showPendingFilter = Boolean(session?.require_moderation || pendingPledges.length > 0);

  const filteredPledges = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pledges
      .filter((p) => {
        if (visibilityFilter === 'pending' && p.moderation_status !== 'pending') return false;
        if (visibilityFilter === 'visible' && !isVisiblePledge(p)) return false;
        if (
          visibilityFilter === 'hidden' &&
          !(p.moderation_status !== 'pending' && p.is_hidden)
        ) {
          return false;
        }
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.review_text?.toLowerCase().includes(q) ?? false) ||
          (p.organization?.toLowerCase().includes(q) ?? false) ||
          (p.email?.toLowerCase().includes(q) ?? false) ||
          (p.message?.toLowerCase().includes(q) ?? false)
        );
      })
      .slice()
      .reverse();
  }, [pledges, searchQuery, visibilityFilter]);

  if (!session) return null;

  const goalProgress = session.engagement_config.goal_enabled
    ? computeGoalProgress(counts.visible, session.engagement_config)
    : null;

  const runPledgeAction = async (pledgeId: string, fn: () => Promise<void>) => {
    if (busyPledgeId) return;
    setBusyPledgeId(pledgeId);
    try {
      await fn();
    } finally {
      setBusyPledgeId(null);
    }
  };

  const openEditDialog = (pledge: PledgeRecord) => {
    setEditTarget(pledge);
    setEditName(pledge.name);
    setEditOrg(pledge.organization ?? '');
  };

  const handleSaveEdit = async () => {
    if (!editTarget || savingEdit) return;
    setSavingEdit(true);
    try {
      const ok = await editPledgeDetails(editTarget.id, {
        name: editName.trim(),
        organization: editOrg.trim() ? editOrg.trim() : null,
      });
      if (ok) {
        setEditTarget(null);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const ok = await deletePledge(deleteTarget);
      if (ok) {
        setDeleteTarget(null);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* KPI Cards */}
      <View style={styles.kpiGrid}>
        <M3Card variant="filled" style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold }]}>
            TOTAL PLEDGES
          </Text>
          <Text style={[styles.kpiValue, { color: palette.onSurface, fontFamily: FONTS.brandExtraBold }]}>
            {pledges.length}
          </Text>
        </M3Card>

        {showPendingFilter && (
          <M3Card
            variant="filled"
            style={[
              styles.kpiCard,
              {
                borderWidth: 1.5,
                borderColor: palette.primary,
              },
            ]}
          >
            <Text style={[styles.kpiLabel, { color: palette.primary, fontFamily: FONTS.bodyBold }]}>
              PENDING APPROVAL
            </Text>
            <Text style={[styles.kpiValue, { color: palette.primary, fontFamily: FONTS.brandExtraBold }]}>
              {pendingPledges.length}
            </Text>
          </M3Card>
        )}

        <M3Card variant="filled" style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold }]}>
            LIVE ON WALL
          </Text>
          <Text style={[styles.kpiValue, { color: palette.primary, fontFamily: FONTS.brandExtraBold }]}>
            {counts.visible}
          </Text>
        </M3Card>

        <M3Card variant="filled" style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold }]}>
            HIDDEN
          </Text>
          <Text style={[styles.kpiValue, { color: palette.onSurface, fontFamily: FONTS.brandExtraBold }]}>
            {counts.hidden}
          </Text>
        </M3Card>

        <M3Card variant="filled" style={styles.kpiCard}>
          <Text style={[styles.kpiLabel, { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyBold }]}>
            MAX WALL GRID
          </Text>
          <Text style={[styles.kpiValue, { color: palette.onSurface, fontFamily: FONTS.brandExtraBold }]}>
            {session.grid_columns} × {session.grid_rows}
          </Text>
        </M3Card>
      </View>

      {/* Goal Progress Card */}
      {goalProgress && (
        <M3Card style={styles.goalCard}>
          <View style={styles.goalHeader}>
            <View style={styles.goalTitleRow}>
              <Target size={18} color={palette.primary} />
              <Text style={[styles.goalTitle, { color: palette.onSurface, fontFamily: FONTS.brandBold }]}>
                {session.engagement_config.goal_label || 'Pledge Goal'}
              </Text>
            </View>
            <View style={styles.goalMetaRow}>
              <Text style={[styles.goalStat, { color: palette.primary, fontFamily: FONTS.bodyBold }]}>
                {goalProgress.current} / {goalProgress.target} ({goalProgress.percent}%)
              </Text>
              {goalProgress.reached && (
                <View style={[styles.reachedBadge, { backgroundColor: palette.primaryContainer }]}>
                  <Text
                    style={[
                      styles.reachedText,
                      { color: palette.onPrimaryContainer, fontFamily: FONTS.bodyBold },
                    ]}
                  >
                    Goal reached
                  </Text>
                </View>
              )}
            </View>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: palette.surfaceContainerHighest }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: palette.primary,
                  width: `${Math.round(goalProgress.ratio * 100)}%`,
                },
              ]}
            />
          </View>
        </M3Card>
      )}

      {/* Pre-Moderation Approval Queue */}
      {pendingPledges.length > 0 && (
        <M3Card
          style={[
            styles.queueCard,
            {
              borderColor: palette.primary,
              backgroundColor: palette.primaryContainer,
            },
          ]}
        >
          <View style={styles.queueHeader}>
            <Clock size={20} color={palette.onPrimaryContainer} />
            <View style={styles.queueTitleWrap}>
              <Text
                style={[
                  styles.queueTitle,
                  { color: palette.onPrimaryContainer, fontFamily: FONTS.brandBold },
                ]}
              >
                Approval Queue ({pendingPledges.length})
              </Text>
              <Text
                style={[
                  styles.queueSubtitle,
                  { color: palette.onPrimaryContainer, fontFamily: FONTS.bodyRegular },
                ]}
              >
                Review new submissions before they spotlight on the big screen wall.
              </Text>
            </View>
          </View>

          <ScrollView
            horizontal={pendingPledges.length > 1}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.queueDeck,
              pendingPledges.length === 1 && styles.queueDeckSingle,
            ]}
          >
            {pendingPledges.map((pending) => {
              const busy = busyPledgeId === pending.id;
              return (
                <View
                  key={pending.id}
                  style={[
                    styles.queueItem,
                    pendingPledges.length === 1 && styles.queueItemSingle,
                    {
                      backgroundColor: palette.surfaceContainerLowest,
                      borderColor: palette.outlineVariant,
                    },
                  ]}
                >
                  {isReviewMode ? (
                    <ReviewContent reviewText={pending.review_text} rating={pending.rating} palette={palette} />
                  ) : (
                    <View style={[styles.queueSigFrame, { borderColor: palette.outlineVariant }]}>
                      <SignatureSvg strokeData={pending.signature_strokes} inkColor="#111827" />
                    </View>
                  )}

                  <View style={styles.queueMeta}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.pledgeName,
                        { color: palette.onSurface, fontFamily: FONTS.bodyBold },
                      ]}
                    >
                      {pending.name || 'Unnamed pledge'}
                    </Text>
                    {pending.organization ? (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.pledgeOrg,
                          { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                        ]}
                      >
                        {pending.organization}
                      </Text>
                    ) : null}
                    {pending.message ? (
                      <Text
                        numberOfLines={isReviewMode ? undefined : 2}
                        style={[
                          styles.pledgeMessage,
                          { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                        ]}
                      >
                        {isReviewMode && 'Extra note · '}“{pending.message}”
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.queueActions}>
                    <M3Button
                      title="Approve & Show Live"
                      size="xs"
                      variant="filled"
                      loading={busy}
                      disabled={busyPledgeId !== null}
                      onPress={() =>
                        void runPledgeAction(pending.id, () => moderatePledge(pending, 'approved'))
                      }
                      icon={<Check size={13} color={palette.onPrimary} />}
                      style={styles.queueApproveBtn}
                    />
                    <M3Button
                      title="Reject"
                      size="xs"
                      variant="outlined"
                      disabled={busyPledgeId !== null}
                      onPress={() =>
                        void runPledgeAction(pending.id, () => moderatePledge(pending, 'rejected'))
                      }
                      icon={<X size={13} color={palette.primary} />}
                    />
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </M3Card>
      )}

      {/* Search & Filter Toolbar */}
      <View style={styles.toolbar}>
        <M3TextField
          label={`Search ${itemLabelPlural}`}
          placeholder={isReviewMode ? 'Name, organization, email, review…' : 'Name, organization, email, message…'}
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="none"
          rightAccessory={
            searchQuery ? (
              <M3IconButton
                accessibilityLabel="Clear search"
                size={28}
                onPress={() => setSearchQuery('')}
                icon={<X size={15} color={palette.onSurfaceVariant} />}
              />
            ) : (
              <Search size={17} color={palette.onSurfaceVariant} />
            )
          }
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <M3Chip
            label="All"
            badge={pledges.length}
            selected={visibilityFilter === 'all'}
            onPress={() => setVisibilityFilter('all')}
          />
          {showPendingFilter && (
            <M3Chip
              label="Pending"
              badge={pendingPledges.length}
              selected={visibilityFilter === 'pending'}
              onPress={() => setVisibilityFilter('pending')}
            />
          )}
          <M3Chip
            label="Live"
            badge={counts.visible}
            selected={visibilityFilter === 'visible'}
            onPress={() => setVisibilityFilter('visible')}
          />
          <M3Chip
            label="Hidden"
            badge={counts.hidden}
            selected={visibilityFilter === 'hidden'}
            onPress={() => setVisibilityFilter('hidden')}
          />
        </ScrollView>
      </View>

      {/* Pledge Cards */}
      {filteredPledges.length === 0 ? (
        <M3Card style={styles.emptyCard}>
          <Text
            style={[
              styles.emptyText,
              { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
            ]}
          >
            {pledges.length === 0
              ? `No ${itemLabelPlural} submitted yet.`
              : `No ${itemLabelPlural} match your current search/filter.`}
          </Text>
        </M3Card>
      ) : (
        <View style={styles.list}>
          {filteredPledges.map((pledge) => {
            const visible = isVisiblePledge(pledge);
            const busy = busyPledgeId === pledge.id;
            const statusConfig =
              pledge.moderation_status === 'pending'
                ? {
                    label: 'Pending',
                    bg: palette.tertiaryContainer,
                    fg: palette.onTertiaryContainer,
                  }
                : pledge.moderation_status === 'rejected'
                  ? {
                      label: 'Rejected',
                      bg: palette.errorContainer,
                      fg: palette.onErrorContainer,
                    }
                  : pledge.is_hidden
                    ? {
                        label: 'Hidden',
                        bg: palette.surfaceContainerHighest,
                        fg: palette.onSurfaceVariant,
                      }
                    : {
                        label: 'Live',
                        bg: palette.primaryContainer,
                        fg: palette.onPrimaryContainer,
                      };

            return (
              <M3Card key={pledge.id} style={styles.pledgeCard}>
                {isReviewMode ? (
                  <ReviewContent reviewText={pledge.review_text} rating={pledge.rating} palette={palette} />
                ) : (
                  <View style={[styles.sigFrame, { borderColor: palette.outlineVariant }]}>
                    <SignatureSvg strokeData={pledge.signature_strokes} inkColor="#111827" />
                  </View>
                )}

                <View style={styles.pledgeHeader}>
                  <View style={styles.pledgeTitleWrap}>
                    <Text
                      style={[
                        styles.pledgeName,
                        { color: palette.onSurface, fontFamily: FONTS.brandBold },
                      ]}
                    >
                      {pledge.name || 'Unnamed pledge'}
                    </Text>
                    {pledge.organization ? (
                      <Text
                        style={[
                          styles.pledgeOrg,
                          { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyMedium },
                        ]}
                      >
                        {pledge.organization}
                      </Text>
                    ) : null}
                  </View>

                  <View style={[styles.statusPill, { backgroundColor: statusConfig.bg }]}>
                    <Text
                      style={[
                        styles.statusPillText,
                        { color: statusConfig.fg, fontFamily: FONTS.bodyBold },
                      ]}
                    >
                      {statusConfig.label}
                    </Text>
                  </View>
                </View>

                {(pledge.email || pledge.phone || pledge.message) && (
                  <View style={[styles.detailsBox, { backgroundColor: palette.surfaceContainer }]}>
                    {pledge.email ? (
                      <Text
                        selectable
                        style={[
                          styles.detailText,
                          { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                        ]}
                      >
                        {pledge.email}
                      </Text>
                    ) : null}
                    {pledge.phone ? (
                      <Text
                        selectable
                        style={[
                          styles.detailText,
                          { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                        ]}
                      >
                        {pledge.phone}
                      </Text>
                    ) : null}
                    {pledge.message ? (
                      <Text
                        style={[
                          styles.pledgeMessage,
                          { color: palette.onSurface, fontFamily: FONTS.bodyRegular },
                        ]}
                      >
                        {isReviewMode && 'Extra note · '}“{pledge.message}”
                      </Text>
                    ) : null}
                  </View>
                )}

                <View style={styles.metaBar}>
                  <Text
                    style={[
                      styles.timestamp,
                      { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
                    ]}
                  >
                    {formatTimestamp(pledge.created_at)}
                  </Text>

                  <View style={styles.switchWrap}>
                    <Text
                      style={[
                        styles.switchLabel,
                        { color: palette.onSurface, fontFamily: FONTS.bodyMedium },
                      ]}
                    >
                      {isReviewMode ? 'Show Review on Wall' : 'Live on Wall'}
                    </Text>
                    <Switch
                      accessibilityLabel={`Show ${pledge.name || 'unnamed pledge'} on showcase wall`}
                      value={visible}
                      disabled={busyPledgeId !== null}
                      onValueChange={(nextVisible) =>
                        void runPledgeAction(pledge.id, () => toggleVisibility(pledge, nextVisible))
                      }
                      trackColor={{
                        false: palette.surfaceContainerHighest,
                        true: palette.primary,
                      }}
                      thumbColor={visible ? palette.onPrimary : palette.outline}
                    />
                  </View>
                </View>

                <View style={styles.cardActions}>
                  {pledge.moderation_status === 'pending' && (
                    <>
                      <M3IconButton
                        accessibilityLabel={`Approve ${pledge.name || 'unnamed pledge'}`}
                        variant="filled"
                        size={36}
                        disabled={busyPledgeId !== null || busy}
                        onPress={() =>
                          void runPledgeAction(pledge.id, () => moderatePledge(pledge, 'approved'))
                        }
                        icon={<Check size={16} color={palette.onPrimary} />}
                      />
                      <M3IconButton
                        accessibilityLabel={`Reject ${pledge.name || 'unnamed pledge'}`}
                        variant="outlined"
                        size={36}
                        disabled={busyPledgeId !== null || busy}
                        onPress={() =>
                          void runPledgeAction(pledge.id, () => moderatePledge(pledge, 'rejected'))
                        }
                        icon={<X size={16} color={palette.primary} />}
                      />
                    </>
                  )}

                  <M3IconButton
                    accessibilityLabel={`Spotlight ${pledge.name || 'unnamed pledge'}`}
                    variant="tonal"
                    size={36}
                    disabled={!visible || busyPledgeId !== null}
                    onPress={() =>
                      void runPledgeAction(pledge.id, () => spotlightPledge(pledge))
                    }
                    icon={<Sparkles size={16} color={palette.onSecondaryContainer} />}
                  />

                  <M3IconButton
                    accessibilityLabel={`Edit ${pledge.name || 'unnamed pledge'}`}
                    variant="outlined"
                    size={36}
                    disabled={busyPledgeId !== null}
                    onPress={() => openEditDialog(pledge)}
                    icon={<Pencil size={16} color={palette.primary} />}
                  />

                  <M3IconButton
                    accessibilityLabel={`Share ${pledge.name || 'unnamed pledge'} SVG`}
                    variant="outlined"
                    size={36}
                    disabled={busyPledgeId !== null}
                    onPress={() =>
                      void runPledgeAction(pledge.id, () => downloadSignatureSvg(pledge))
                    }
                    icon={<Download size={16} color={palette.primary} />}
                  />

                  <M3IconButton
                    accessibilityLabel={`Delete ${pledge.name || 'unnamed pledge'}`}
                    variant="danger"
                    size={36}
                    disabled={busyPledgeId !== null}
                    onPress={() => setDeleteTarget(pledge)}
                    icon={<Trash2 size={16} color={palette.onErrorContainer} />}
                  />
                </View>
              </M3Card>
            );
          })}
        </View>
      )}

      {/* Edit Name / Organization Dialog */}
      <M3Dialog
        open={Boolean(editTarget)}
        title="Edit Pledge Details"
        onClose={() => {
          if (!savingEdit) setEditTarget(null);
        }}
        actions={
          <>
            <M3Button
              title="Cancel"
              variant="text"
              disabled={savingEdit}
              onPress={() => setEditTarget(null)}
            />
            <M3Button
              title="Save"
              variant="filled"
              loading={savingEdit}
              onPress={() => void handleSaveEdit()}
            />
          </>
        }
      >
        <M3TextField
          label="Signer Name"
          placeholder="Unnamed pledge"
          maxLength={100}
          value={editName}
          onChangeText={setEditName}
        />
        <M3TextField
          label="Organization / Role"
          placeholder="Optional"
          maxLength={120}
          value={editOrg}
          onChangeText={setEditOrg}
        />
      </M3Dialog>

      {/* Delete Single Pledge Confirmation Dialog */}
      <M3Dialog
        open={Boolean(deleteTarget)}
        title="Delete Pledge?"
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        actions={
          <>
            <M3Button
              title="Cancel"
              variant="text"
              disabled={deleting}
              onPress={() => setDeleteTarget(null)}
            />
            <M3Button
              title="Delete"
              variant="danger"
              loading={deleting}
              onPress={() => void handleConfirmDelete()}
            />
          </>
        }
      >
        <Text
          style={[
            styles.dialogBody,
            { color: palette.onSurfaceVariant, fontFamily: FONTS.bodyRegular },
          ]}
        >
          Permanently remove{' '}
          <Text style={{ color: palette.onSurface, fontFamily: FONTS.bodyBold }}>
            {deleteTarget?.name || (isReviewMode ? 'this review' : 'this pledge')}
          </Text>{' '}
          {isReviewMode ? 'from this review wall?' : 'and its signature from this pledge wall?'}
        </Text>
      </M3Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 16,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    flexGrow: 1,
    flexBasis: '46%',
    borderRadius: 20,
    padding: 14,
    gap: 4,
  },
  kpiLabel: {
    fontSize: 10,
    letterSpacing: 0.8,
  },
  kpiValue: {
    fontSize: 24,
  },
  goalCard: {
    gap: 10,
  },
  goalHeader: {
    gap: 6,
  },
  goalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  goalTitle: {
    fontSize: 16,
  },
  goalMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  goalStat: {
    fontSize: 13,
  },
  reachedBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  reachedText: {
    fontSize: 11,
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  queueCard: {
    gap: 14,
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  queueTitleWrap: {
    flex: 1,
    gap: 2,
  },
  queueTitle: {
    fontSize: 17,
  },
  queueSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    opacity: 0.9,
  },
  queueDeck: {
    gap: 12,
  },
  queueDeckSingle: {
    width: '100%',
  },
  queueItem: {
    width: 280,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 10,
    justifyContent: 'space-between',
  },
  queueItemSingle: {
    width: '100%',
  },
  queueSigFrame: {
    height: 88,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
    padding: 8,
  },
  queueMeta: {
    gap: 3,
  },
  queueActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  queueApproveBtn: {
    flex: 1,
  },
  toolbar: {
    gap: 10,
  },
  filterRow: {
    gap: 8,
  },
  emptyCard: {
    paddingVertical: 28,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  list: {
    gap: 12,
  },
  pledgeCard: {
    gap: 12,
  },
  sigFrame: {
    height: 92,
    borderRadius: 14,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
    padding: 8,
  },
  pledgeHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  pledgeTitleWrap: {
    flex: 1,
    gap: 2,
  },
  pledgeName: {
    fontSize: 16,
  },
  pledgeOrg: {
    fontSize: 13,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillText: {
    fontSize: 11,
  },
  detailsBox: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 3,
  },
  detailText: {
    fontSize: 12,
  },
  reviewBox: {
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  ratingText: {
    fontSize: 15,
  },
  reviewText: {
    fontSize: 14,
    lineHeight: 21,
  },
  pledgeMessage: {
    fontSize: 13,
    fontStyle: 'italic',
    lineHeight: 18,
  },
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  timestamp: {
    fontSize: 12,
    flex: 1,
  },
  switchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchLabel: {
    fontSize: 13,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  dialogBody: {
    fontSize: 14,
    lineHeight: 20,
  },
});
