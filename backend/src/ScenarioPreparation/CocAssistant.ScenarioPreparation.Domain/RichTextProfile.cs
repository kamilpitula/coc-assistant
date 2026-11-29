namespace CocAssistant.ScenarioPreparation.Domain;

/// <summary>
/// Which rich-text profile validates a document (ADR 0015 amendment 2). Standard is the default used by every field
/// except Scene Keeper notes, which uses SceneKeeperNotes and is the only profile that accepts a Mention.
/// </summary>
public enum RichTextProfile
{
    Standard,
    SceneKeeperNotes,
}
