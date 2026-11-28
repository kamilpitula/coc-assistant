namespace CocAssistant.ScenarioPreparation.Domain;

/// <summary>
/// Validates a Lexical serialized editor state against the allowed nodes (ADR 0015). It only reads the JSON; the caller
/// stores the validated text unchanged.
/// </summary>
public static class RichTextDocument
{
    /// <summary>200 KB as 204,800 bytes of UTF-8 in the JSON text as received.</summary>
    public const int MaxBytes = 204_800;

    public static RichTextOutcome Validate(string json, RichTextProfile profile = RichTextProfile.Standard)
    {
        if (Encoding.UTF8.GetByteCount(json) > MaxBytes)
        {
            return RichTextOutcome.TooLarge;
        }

        try
        {
            using var document = JsonDocument.Parse(json);
            return ValidateRoot(document.RootElement, RichTextNodeRules.For(profile));
        }
        catch (JsonException)
        {
            return RichTextOutcome.Malformed;
        }
    }

    /// <summary>
    /// True when a <c>text</c> node holds text that is not blank after <c>Trim()</c>; mirrors the frontend <c>isEmptyRichText</c>
    /// and shares its cases (rich-text-fixtures.json, textPresence). Malformed input has no visible text.
    /// </summary>
    public static bool HasVisibleText(string json)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            return document.RootElement.ValueKind == JsonValueKind.Object
                && document.RootElement.TryGetProperty("root", out var root)
                && ContainsVisibleText(root);
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static bool ContainsVisibleText(JsonElement node)
    {
        if (node.ValueKind != JsonValueKind.Object)
        {
            return false;
        }

        if (node.TryGetProperty("text", out var text) && text.ValueKind == JsonValueKind.String && text.GetString()!.Trim().Length > 0)
        {
            return true;
        }

        if (node.TryGetProperty("type", out var type) && type.ValueKind == JsonValueKind.String && type.GetString() == "mention")
        {
            return true;
        }

        return node.TryGetProperty("children", out var children)
            && children.ValueKind == JsonValueKind.Array
            && children.EnumerateArray().Any(ContainsVisibleText);
    }

    private static RichTextOutcome ValidateRoot(JsonElement document, IReadOnlyDictionary<string, RichTextNodeRule> rules)
    {
        if (document.ValueKind != JsonValueKind.Object
            || !document.TryGetProperty("root", out var root)
            || root.ValueKind != JsonValueKind.Object)
        {
            return RichTextOutcome.Malformed;
        }

        return NodeIsAllowed(root, "root", rules) ? RichTextOutcome.Accepted : RichTextOutcome.DisallowedContent;
    }

    private static bool NodeIsAllowed(JsonElement node, string expectedType, IReadOnlyDictionary<string, RichTextNodeRule> rules)
    {
        if (!TryReadType(node, out var type)
            || type != expectedType
            || !rules.TryGetValue(expectedType, out var rule)
            || !rule.PropertiesAreValid(node))
        {
            return false;
        }

        return rule.IsLeaf ? HasNoChildren(node) : ChildrenAreAllowed(node, rule, rules);
    }

    private static bool HasNoChildren(JsonElement node) =>
        !node.TryGetProperty("children", out var children)
        || (children.ValueKind == JsonValueKind.Array && children.GetArrayLength() == 0);

    private static bool ChildrenAreAllowed(JsonElement node, RichTextNodeRule rule, IReadOnlyDictionary<string, RichTextNodeRule> rules)
    {
        if (!node.TryGetProperty("children", out var children) || children.ValueKind != JsonValueKind.Array)
        {
            return false;
        }

        foreach (var child in children.EnumerateArray())
        {
            if (!TryReadType(child, out var childType)
                || !rule.AllowedChildTypes.Contains(childType)
                || !NodeIsAllowed(child, childType, rules))
            {
                return false;
            }
        }

        return true;
    }

    private static bool TryReadType(JsonElement node, out string type)
    {
        type = string.Empty;
        if (node.ValueKind != JsonValueKind.Object
            || !node.TryGetProperty("type", out var value)
            || value.ValueKind != JsonValueKind.String)
        {
            return false;
        }

        type = value.GetString() ?? string.Empty;
        return true;
    }
}
