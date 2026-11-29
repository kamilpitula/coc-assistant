namespace CocAssistant.ScenarioPreparation.Domain;

/// <summary>
/// The allowed Lexical nodes as a table from node type to its rule (ADR 0015), built per profile from one definition.
/// Mirrors the frontend list in frontend/src/shared/services/richText.ts; specs/scenario-preparation/rich-text-fixtures.json
/// is the shared definition. Only the SceneKeeperNotes profile knows the mention node, so any other field refuses it.
/// </summary>
public static class RichTextNodeRules
{
    private const int AllowedFormatBits = 1 | 2 | 4 | 8;

    private static readonly HashSet<string> Inline = ["text", "link", "linebreak"];
    private static readonly HashSet<string> SceneKeeperNotesInline = ["text", "link", "linebreak", "mention"];

    /// <summary>The rules for a profile; each profile gets its own table built from the one definition below.</summary>
    public static IReadOnlyDictionary<string, RichTextNodeRule> For(RichTextProfile profile)
    {
        var inline = profile == RichTextProfile.SceneKeeperNotes ? SceneKeeperNotesInline : Inline;
        var rules = new Dictionary<string, RichTextNodeRule>
        {
            ["root"] = new(new HashSet<string> { "paragraph", "heading", "quote", "list" }, _ => true),
            ["paragraph"] = new(inline, _ => true),
            ["heading"] = new(inline, node => StringIsOneOf(node, "tag", "h3", "h4")),
            ["quote"] = new(inline, _ => true),
            ["list"] = new(new HashSet<string> { "listitem" }, node => StringIsOneOf(node, "listType", "bullet", "number")),
            ["listitem"] = new(new HashSet<string> { "text", "link", "linebreak", "list" }, _ => true),
            ["link"] = new(new HashSet<string> { "text", "linebreak" }, LinkIsValid),
            ["text"] = new(new HashSet<string>(), TextIsValid, IsLeaf: true),
            ["linebreak"] = new(new HashSet<string>(), _ => true, IsLeaf: true),
        };

        if (profile == RichTextProfile.SceneKeeperNotes)
        {
            rules["mention"] = new(new HashSet<string>(), MentionIsValid, IsLeaf: true);
            rules["listitem"] = new(new HashSet<string> { "text", "link", "linebreak", "mention", "list" }, _ => true);
        }

        return rules;
    }

    /// <summary>True for an absolute http or https address with a host.</summary>
    public static bool IsAllowedLinkUrl(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri)
        && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps)
        && uri.Host.Length > 0;

    private static bool StringIsOneOf(JsonElement node, string property, params string[] allowed) =>
        node.TryGetProperty(property, out var value)
        && value.ValueKind == JsonValueKind.String
        && allowed.Contains(value.GetString());

    private static bool IsGuidString(JsonElement node, string property) =>
        node.TryGetProperty(property, out var value)
        && value.ValueKind == JsonValueKind.String
        && Guid.TryParse(value.GetString(), out _);

    private static bool IsAbsentOrNull(JsonElement node, string property) =>
        !node.TryGetProperty(property, out var value)
        || value.ValueKind == JsonValueKind.Null;

    /// <summary>
    /// A Mention holds its target type and id with the name shown when it was made or last resolved (1-200 characters),
    /// and, for a Handout only, its owner. It never checks that the target exists (spec.md, Save).
    /// </summary>
    private static bool MentionIsValid(JsonElement node)
    {
        if (!StringIsOneOf(node, "targetType", "Investigator", "HumanNpc", "MythosCreature", "Item", "Handout"))
        {
            return false;
        }

        if (!IsGuidString(node, "targetId"))
        {
            return false;
        }

        if (!node.TryGetProperty("lastKnownName", out var name)
            || name.ValueKind != JsonValueKind.String
            || name.GetString() is not { Length: >= 1 and <= 200 })
        {
            return false;
        }

        if (node.GetProperty("targetType").GetString() == "Handout")
        {
            return StringIsOneOf(node, "ownerType", "Scene", "Item") && IsGuidString(node, "ownerId");
        }

        return IsAbsentOrNull(node, "ownerType") && IsAbsentOrNull(node, "ownerId");
    }

    private static bool LinkIsValid(JsonElement node) =>
        node.TryGetProperty("url", out var url)
        && url.ValueKind == JsonValueKind.String
        && IsAllowedLinkUrl(url.GetString())
        && StringIsOneOf(node, "target", "_blank")
        && StringIsOneOf(node, "rel", "noopener noreferrer");

    private static bool TextIsValid(JsonElement node) => FormatIsAllowed(node) && StyleIsEmpty(node);

    private static bool FormatIsAllowed(JsonElement node)
    {
        if (!node.TryGetProperty("format", out var format))
        {
            return true;
        }

        return format.ValueKind == JsonValueKind.Number
            && format.TryGetInt32(out var bits)
            && bits >= 0
            && (bits & ~AllowedFormatBits) == 0;
    }

    private static bool StyleIsEmpty(JsonElement node) =>
        !node.TryGetProperty("style", out var style)
        || (style.ValueKind == JsonValueKind.String && style.GetString() == string.Empty);
}
