namespace CocAssistant.ScenarioPreparation.Domain;

/// <summary>The kind of Campaign material a Mention points at (specs/mentions/spec.md, Mention node).</summary>
public enum MentionTargetType
{
    Investigator,
    HumanNpc,
    MythosCreature,
    Item,
    Handout,
}

/// <summary>The owner a Handout Mention names. Any other Mention carries no owner.</summary>
public enum MentionOwnerType
{
    Scene,
    Item,
}

/// <summary>One distinct Mention target in Keeper notes, with the owner for a Handout.</summary>
public sealed record MentionTarget(MentionTargetType TargetType, Guid TargetId, MentionOwnerType? OwnerType, Guid? OwnerId);

/// <summary>Reads the distinct Mention targets out of Keeper notes JSON for resolution (specs/mentions/spec.md, Resolution).</summary>
public static class KeeperNotesMentions
{
    /// <summary>The distinct targets in document order. Malformed or null notes give none, as do malformed entries.</summary>
    public static IReadOnlyList<MentionTarget> Extract(string? json)
    {
        if (string.IsNullOrEmpty(json))
        {
            return [];
        }

        try
        {
            using var document = JsonDocument.Parse(json);
            var found = new List<MentionTarget>();
            if (document.RootElement.ValueKind == JsonValueKind.Object
                && document.RootElement.TryGetProperty("root", out var root)
                && root.ValueKind == JsonValueKind.Object)
            {
                Collect(root, found);
            }

            return found.Distinct().ToList();
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static void Collect(JsonElement node, List<MentionTarget> found)
    {
        if (node.ValueKind != JsonValueKind.Object)
        {
            return;
        }

        if (TryReadType(node) == "mention" && TryReadTarget(node) is { } target)
        {
            found.Add(target);
        }

        if (node.TryGetProperty("children", out var children) && children.ValueKind == JsonValueKind.Array)
        {
            foreach (var child in children.EnumerateArray())
            {
                Collect(child, found);
            }
        }
    }

    private static string? TryReadType(JsonElement node) =>
        node.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.String ? type.GetString() : null;

    private static MentionTarget? TryReadTarget(JsonElement node)
    {
        if (!TryReadGuid(node, "targetId", out var id))
        {
            return null;
        }

        if (!node.TryGetProperty("targetType", out var targetType)
            || targetType.ValueKind != JsonValueKind.String
            || !Enum.TryParse<MentionTargetType>(targetType.GetString(), out var type))
        {
            return null;
        }

        return new MentionTarget(type, id, TryReadOwnerType(node, out var owner) ? owner : null, TryReadGuid(node, "ownerId", out var ownerId) ? ownerId : null);
    }

    private static bool TryReadGuid(JsonElement node, string property, out Guid id)
    {
        id = Guid.Empty;
        return node.TryGetProperty(property, out var value)
            && value.ValueKind == JsonValueKind.String
            && Guid.TryParse(value.GetString(), out id);
    }

    private static bool TryReadOwnerType(JsonElement node, out MentionOwnerType owner)
    {
        owner = default;
        return node.TryGetProperty("ownerType", out var value)
            && value.ValueKind == JsonValueKind.String
            && Enum.TryParse<MentionOwnerType>(value.GetString(), out owner);
    }
}
