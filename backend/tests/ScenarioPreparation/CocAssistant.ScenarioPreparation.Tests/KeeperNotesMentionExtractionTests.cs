namespace CocAssistant.ScenarioPreparation.Tests;

/// <summary>Mention targets are read out of Keeper notes for resolution (PBI-MEN-001 D2, spec.md Resolution).</summary>
public class KeeperNotesMentionExtractionTests
{
    private const string KnottId = "11111111-1111-1111-1111-111111111111";
    private const string DiaryId = "22222222-2222-2222-2222-222222222222";
    private const string HandoutId = "33333333-3333-3333-3333-333333333333";
    private const string SceneId = "44444444-4444-4444-4444-444444444444";

    private static string Mention(string targetType, string targetId, string name, string owner = "") =>
        $"{{\"type\":\"mention\",\"version\":1,\"targetType\":\"{targetType}\",\"targetId\":\"{targetId}\",\"lastKnownName\":\"{name}\"{owner}}}";

    private static string Notes(params string[] children) =>
        $"{{\"root\":{{\"type\":\"root\",\"children\":[{{\"type\":\"paragraph\",\"children\":[{string.Join(",", children)}]}}]}}}}";

    [Fact]
    public void Given_null_notes_When_extracting_Then_there_are_no_targets()
    {
        Assert.Empty(KeeperNotesMentions.Extract(null));
    }

    [Fact]
    public void Given_malformed_notes_When_extracting_Then_there_are_no_targets()
    {
        Assert.Empty(KeeperNotesMentions.Extract("{not json"));
    }

    [Fact]
    public void Given_notes_without_mentions_When_extracting_Then_there_are_no_targets()
    {
        Assert.Empty(KeeperNotesMentions.Extract(Notes("{\"type\":\"text\",\"text\":\"Cellar key\"}")));
    }

    [Fact]
    public void Given_repeated_mentions_of_one_target_When_extracting_Then_the_target_appears_once()
    {
        var mention = Mention("HumanNpc", KnottId, "Mr. Knott");

        var targets = KeeperNotesMentions.Extract(Notes(mention, "{\"type\":\"text\",\"text\":\" and \"}", mention));

        Assert.Equal([new MentionTarget(MentionTargetType.HumanNpc, Guid.Parse(KnottId), null, null)], targets);
    }

    [Fact]
    public void Given_mentions_of_several_targets_When_extracting_Then_every_target_appears_in_document_order()
    {
        var knott = Mention("HumanNpc", KnottId, "Mr. Knott");
        var diary = Mention("Item", DiaryId, "The diary");
        var handout = Mention("Handout", HandoutId, "The front door", $",\"ownerType\":\"Scene\",\"ownerId\":\"{SceneId}\"");

        var targets = KeeperNotesMentions.Extract(Notes(diary, knott, handout));

        Assert.Equal(
            [
                new MentionTarget(MentionTargetType.Item, Guid.Parse(DiaryId), null, null),
                new MentionTarget(MentionTargetType.HumanNpc, Guid.Parse(KnottId), null, null),
                new MentionTarget(MentionTargetType.Handout, Guid.Parse(HandoutId), MentionOwnerType.Scene, Guid.Parse(SceneId)),
            ],
            targets);
    }

    [Fact]
    public void Given_a_mention_nested_in_a_list_item_When_extracting_Then_it_is_found()
    {
        var notes = "{\"root\":{\"type\":\"root\",\"children\":[{\"type\":\"list\",\"listType\":\"bullet\",\"children\":[{\"type\":\"listitem\",\"value\":1,\"children\":["
            + Mention("MythosCreature", KnottId, "Ghoul") + "]}]}]}}";

        var targets = KeeperNotesMentions.Extract(notes);

        Assert.Equal([new MentionTarget(MentionTargetType.MythosCreature, Guid.Parse(KnottId), null, null)], targets);
    }

    [Fact]
    public void Given_malformed_mention_entries_When_extracting_Then_they_are_skipped()
    {
        var unknownType = Mention("Campaign", KnottId, "Mr. Knott");
        var badId = Mention("HumanNpc", "not-a-guid", "Mr. Knott");
        var valid = Mention("HumanNpc", KnottId, "Mr. Knott");

        var targets = KeeperNotesMentions.Extract(Notes(unknownType, badId, valid));

        Assert.Equal([new MentionTarget(MentionTargetType.HumanNpc, Guid.Parse(KnottId), null, null)], targets);
    }
}
