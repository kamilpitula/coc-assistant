namespace CocAssistant.ScenarioPreparation.Controllers;

/// <summary>One Approved Investigator as a Mention target.</summary>
public sealed record MentionInvestigatorResponse(Guid Id, string Name);

/// <summary>One Non-Player Entity as a Mention target.</summary>
public sealed record MentionNonPlayerEntityResponse(Guid Id, string Type, string Name);

/// <summary>One Item as a Mention target, with its holder (null while no one holds it).</summary>
public sealed record MentionItemResponse(Guid Id, string Name, ItemHolderResponse? Holder);

/// <summary>A Handout's owner: the owning Scene with its Scenario title, or the owning Item with no Scenario title.</summary>
public sealed record MentionHandoutOwnerResponse(string Type, Guid Id, string Title, string? ScenarioTitle);

/// <summary>One Handout as a Mention target, with its owner.</summary>
public sealed record MentionHandoutResponse(Guid Id, string Title, string Kind, string Visibility, MentionHandoutOwnerResponse Owner);

/// <summary>The Campaign's Mention targets for the typeahead, each list ordered by name or title, then id.</summary>
public sealed record MentionTargetsResponse(
    IReadOnlyList<MentionInvestigatorResponse> Investigators,
    IReadOnlyList<MentionNonPlayerEntityResponse> NonPlayerEntities,
    IReadOnlyList<MentionItemResponse> Items,
    IReadOnlyList<MentionHandoutResponse> Handouts);
