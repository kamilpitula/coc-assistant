namespace CocAssistant.ScenarioPreparation.Controllers;

/// <summary>A Scene as listed on its Scenario. The position is never sent; clients use list order.</summary>
public sealed record SceneSummaryResponse(Guid Id, string Title, string Status, DateTimeOffset? StartedAt, DateTimeOffset? FinishedAt);

/// <summary>A Mention target with its current name, or a null name when the target no longer resolves (specs/mentions/spec.md, Resolution). The owning Scenario is set only for a Handout resolved under its stored Scene owner. The Reveal count is set only for a Player-facing Handout Mention of an Active or Finished Scene (PBI-MEN-004 D2).</summary>
public sealed record KeeperNotesMentionResponse(string TargetType, Guid TargetId, string? OwnerType, Guid? OwnerId, Guid? OwnerScenarioId, string? Name, int? RevealedToPresentCount);

/// <summary>
/// A Scene with its location, Keeper notes, their own version (ADR 0037), Non-Player Entity links and Item links in the order linked, Handout summaries in stored order,
/// the ids of the Investigators present, and the Mention targets resolved from the Keeper notes. <c>Location</c> is "" when empty;
/// <c>KeeperNotes</c> is the stored document or null.
/// </summary>
public sealed record SceneResponse(
    Guid Id,
    string Title,
    string Location,
    JsonElement? KeeperNotes,
    int NotesVersion,
    string Status,
    DateTimeOffset? StartedAt,
    DateTimeOffset? FinishedAt,
    IReadOnlyList<NonPlayerEntityLinkResponse> NonPlayerEntityLinks,
    IReadOnlyList<ItemLinkResponse> ItemLinks,
    IReadOnlyList<HandoutSummaryResponse> Handouts,
    IReadOnlyList<Guid> InvestigatorsPresent,
    IReadOnlyList<KeeperNotesMentionResponse> KeeperNotesMentions);

/// <summary>A Scenario's Scenes in prepared order.</summary>
public sealed record SceneListResponse(IReadOnlyList<SceneSummaryResponse> Scenes);

/// <summary>The Keeper notes saved through the Keeper notes endpoint, with the incremented version (ADR 0037).</summary>
public sealed record SceneKeeperNotesResponse(JsonElement? KeeperNotes, int NotesVersion);
