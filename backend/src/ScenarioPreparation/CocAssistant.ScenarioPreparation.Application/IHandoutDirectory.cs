namespace CocAssistant.ScenarioPreparation.Application;

/// <summary>A Handout for Mention resolution: its title with its owner, which a Mention of it must name. The owning Scenario is set for a Scene owner and null for an Item owner.</summary>
public sealed record HandoutIdentity(Guid Id, string Title, MentionOwnerType OwnerType, Guid OwnerId, Guid? ScenarioId);

/// <summary>One row of the Campaign's Handout list: the title with its kind, visibility, and owner.</summary>
public sealed record CampaignHandout(Guid Id, string Title, HandoutKind Kind, HandoutVisibility Visibility, MentionOwnerType OwnerType, Guid OwnerId, string OwnerTitle, string? ScenarioTitle);

/// <summary>Application read port for Handouts by id across owners, implemented by Infrastructure as a projection.</summary>
public interface IHandoutDirectory
{
    /// <summary>The Handouts with the given ids that belong to the Campaign through their owning Scene or Item.</summary>
    Task<IReadOnlyList<HandoutIdentity>> ListByIdsAsync(Guid campaignId, IReadOnlyCollection<Guid> handoutIds, CancellationToken cancellationToken);

    /// <summary>The Campaign's Handouts through their owning Scene or Item, ordered by title, then id. The owning Scene's Scenario title is null for an Item owner.</summary>
    Task<IReadOnlyList<CampaignHandout>> ListForCampaignAsync(Guid campaignId, CancellationToken cancellationToken);
}
