namespace CocAssistant.ScenarioPreparation.Application;

/// <summary>A Handout for Mention resolution: its title with its owner, which a Mention of it must name.</summary>
public sealed record HandoutIdentity(Guid Id, string Title, MentionOwnerType OwnerType, Guid OwnerId);

/// <summary>Application read port for Handouts by id across owners, implemented by Infrastructure as a projection.</summary>
public interface IHandoutDirectory
{
    /// <summary>The Handouts with the given ids that belong to the Campaign through their owning Scene or Item.</summary>
    Task<IReadOnlyList<HandoutIdentity>> ListByIdsAsync(Guid campaignId, IReadOnlyCollection<Guid> handoutIds, CancellationToken cancellationToken);
}
