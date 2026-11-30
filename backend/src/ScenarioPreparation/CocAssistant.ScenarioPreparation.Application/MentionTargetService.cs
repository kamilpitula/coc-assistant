namespace CocAssistant.ScenarioPreparation.Application;

/// <summary>One Approved Investigator as a Mention target (specs/mentions/spec.md, Suggestions).</summary>
public sealed record MentionInvestigatorTarget(Guid Id, string Name);

/// <summary>One Item as a Mention target, with its holder (null while no one holds it).</summary>
public sealed record MentionItemTarget(Guid Id, string Name, Guid? HolderInvestigatorId);

/// <summary>The Campaign's Mention targets for the typeahead: its Approved Investigators, Non-Player Entities, Items, and Handouts.</summary>
public sealed record MentionTargets(
    IReadOnlyList<MentionInvestigatorTarget> Investigators,
    IReadOnlyList<NonPlayerEntitySummary> NonPlayerEntities,
    IReadOnlyList<MentionItemTarget> Items,
    IReadOnlyList<CampaignHandout> Handouts);

/// <summary>
/// Lists the Campaign's Mention targets for its Keeper (specs/mentions/spec.md, Suggestions). Only Approved Investigators are
/// listed, and every row belongs to the Campaign. Anyone else gets null before any target is read (ADR 0013).
/// </summary>
public class MentionTargetService
{
    private readonly ICampaignKeepers _keepers;
    private readonly IInvestigatorNames _investigators;
    private readonly INonPlayerEntityDirectory _entities;
    private readonly IItemDirectory _items;
    private readonly IHandoutDirectory _handouts;

    public MentionTargetService(
        ICampaignKeepers keepers,
        IInvestigatorNames investigators,
        INonPlayerEntityDirectory entities,
        IItemDirectory items,
        IHandoutDirectory handouts)
    {
        _keepers = keepers;
        _investigators = investigators;
        _entities = entities;
        _items = items;
        _handouts = handouts;
    }

    /// <summary>The Campaign's Mention targets; null when the caller is not the Keeper.</summary>
    public async Task<MentionTargets?> ListAsync(Guid campaignId, Guid callerAccountId, CancellationToken cancellationToken)
    {
        if (!await _keepers.IsKeeperAsync(campaignId, callerAccountId, cancellationToken))
        {
            return null;
        }

        var investigators = await _investigators.ApprovedNamesAsync(campaignId, cancellationToken);
        var entities = await _entities.ListForCampaignAsync(campaignId, cancellationToken);
        var items = await _items.ListForCampaignAsync(campaignId, cancellationToken);
        var handouts = await _handouts.ListForCampaignAsync(campaignId, cancellationToken);
        return new MentionTargets(
            investigators
                .OrderBy(investigator => investigator.Value)
                .ThenBy(investigator => investigator.Key)
                .Select(investigator => new MentionInvestigatorTarget(investigator.Key, investigator.Value))
                .ToList(),
            entities,
            items.Select(item => new MentionItemTarget(item.Id, item.Name, item.HolderInvestigatorId)).ToList(),
            handouts.OrderBy(handout => handout.Title).ThenBy(handout => handout.Id).ToList());
    }
}
