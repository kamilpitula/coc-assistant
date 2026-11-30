namespace CocAssistant.ScenarioPreparation.Application;

/// <summary>A Mention target with its current name, or a null name when the target no longer resolves (specs/mentions/spec.md, Resolution). The owning Scenario is set only for a Handout resolved under its stored Scene owner. The Reveal count is left null here; SceneService.ToDetailAsync applies HandoutRevealCounts to it (PBI-MEN-004 D2).</summary>
public sealed record ResolvedKeeperNotesMention(MentionTargetType TargetType, Guid TargetId, MentionOwnerType? OwnerType, Guid? OwnerId, Guid? OwnerScenarioId, string? Name, int? RevealedToPresentCount = null);

/// <summary>
/// Resolves the distinct Mention targets in Keeper notes to their current names for the Scene read
/// (specs/mentions/spec.md, Resolution). Every lookup is scoped to the Scene's Campaign: missing targets, targets of
/// another Campaign, unapproved Investigators, and Handouts under the wrong owner all resolve to a null name. A save is
/// never refused because a target no longer exists, and resolution never changes the stored notes.
/// </summary>
public class KeeperNotesMentionResolver
{
    private readonly IInvestigatorNames _investigators;
    private readonly INonPlayerEntityDirectory _entities;
    private readonly IItemDirectory _items;
    private readonly IHandoutDirectory _handouts;

    public KeeperNotesMentionResolver(
        IInvestigatorNames investigators,
        INonPlayerEntityDirectory entities,
        IItemDirectory items,
        IHandoutDirectory handouts)
    {
        _investigators = investigators;
        _entities = entities;
        _items = items;
        _handouts = handouts;
    }

    public async Task<IReadOnlyList<ResolvedKeeperNotesMention>> ResolveAsync(Guid campaignId, string? keeperNotes, CancellationToken cancellationToken)
    {
        var targets = KeeperNotesMentions.Extract(keeperNotes);
        if (targets.Count == 0)
        {
            return [];
        }

        var investigators = targets.Any(IsInvestigator) ? await _investigators.ApprovedNamesAsync(campaignId, cancellationToken) : new Dictionary<Guid, string>();
        var entities = TargetsEntity(targets) ? await _entities.ListForCampaignAsync(campaignId, cancellationToken) : [];
        var items = targets.Any(IsItem) ? await _items.ListForCampaignAsync(campaignId, cancellationToken) : [];
        var handouts = targets.Any(IsHandout) ? await _handouts.ListByIdsAsync(campaignId, HandoutIds(targets), cancellationToken) : [];
        return targets.Select(target => Resolve(target, investigators, entities, items, handouts)).ToList();
    }

    private static bool IsInvestigator(MentionTarget target) => target.TargetType == MentionTargetType.Investigator;

    private static bool TargetsEntity(IReadOnlyList<MentionTarget> targets) =>
        targets.Any(target => target.TargetType is MentionTargetType.HumanNpc or MentionTargetType.MythosCreature);

    private static bool IsItem(MentionTarget target) => target.TargetType == MentionTargetType.Item;

    private static bool IsHandout(MentionTarget target) => target.TargetType == MentionTargetType.Handout;

    private static IReadOnlyCollection<Guid> HandoutIds(IReadOnlyList<MentionTarget> targets) =>
        targets.Where(IsHandout).Select(target => target.TargetId).Distinct().ToList();

    private static ResolvedKeeperNotesMention Resolve(
        MentionTarget target,
        IReadOnlyDictionary<Guid, string> investigators,
        IReadOnlyList<NonPlayerEntitySummary> entities,
        IReadOnlyList<ItemSummary> items,
        IReadOnlyList<HandoutIdentity> handouts)
    {
        if (target.TargetType != MentionTargetType.Handout)
        {
            return new(target.TargetType, target.TargetId, target.OwnerType, target.OwnerId, null, target.TargetType switch
            {
                MentionTargetType.Investigator => investigators.TryGetValue(target.TargetId, out var investigator) ? investigator : null,
                MentionTargetType.HumanNpc => EntityName(entities, NonPlayerEntityType.HumanNpc, target.TargetId),
                MentionTargetType.MythosCreature => EntityName(entities, NonPlayerEntityType.MythosCreature, target.TargetId),
                _ => items.FirstOrDefault(item => item.Id == target.TargetId)?.Name,
            }, null);
        }

        var (title, scenarioId) = ResolveHandout(target, handouts);
        return new(target.TargetType, target.TargetId, target.OwnerType, target.OwnerId, scenarioId, title, null);
    }

    private static (string? Title, Guid? ScenarioId) ResolveHandout(MentionTarget target, IReadOnlyList<HandoutIdentity> handouts)
    {
        var handout = handouts.FirstOrDefault(candidate => candidate.Id == target.TargetId && candidate.OwnerType == target.OwnerType && candidate.OwnerId == target.OwnerId);
        return handout is null ? (null, null) : (handout.Title, handout.ScenarioId);
    }

    private static string? EntityName(IReadOnlyList<NonPlayerEntitySummary> entities, NonPlayerEntityType type, Guid id) =>
        entities.FirstOrDefault(entity => entity.Type == type && entity.Id == id)?.Name;
}
