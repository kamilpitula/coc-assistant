namespace CocAssistant.ScenarioPreparation.Tests;

/// <summary>A Mention is accepted only in Scene Keeper notes and only with a well-formed shape (PBI-MEN-001 D1).</summary>
public class RichTextMentionTests
{
    private const string TargetId = "11111111-1111-1111-1111-111111111111";
    private const string OwnerId = "22222222-2222-2222-2222-222222222222";

    private static string Mention(string targetType, string targetId, string name, string owner = "") =>
        $"{{\"type\":\"mention\",\"version\":1,\"targetType\":\"{targetType}\",\"targetId\":\"{targetId}\",\"lastKnownName\":\"{name}\"{owner}}}";

    private static string ParagraphOf(string child) =>
        $"{{\"root\":{{\"type\":\"root\",\"children\":[{{\"type\":\"paragraph\",\"children\":[{child}]}}]}}}}";

    private static readonly string NpcMention = Mention("HumanNpc", TargetId, "Mr. Knott");

    [Fact]
    public void Given_a_mention_When_validating_with_the_standard_profile_Then_it_is_refused()
    {
        Assert.Equal(RichTextOutcome.DisallowedContent, RichTextDocument.Validate(ParagraphOf(NpcMention), RichTextProfile.Standard));
    }

    [Fact]
    public void Given_a_mention_in_a_paragraph_When_validating_scene_keeper_notes_Then_it_is_accepted()
    {
        Assert.Equal(RichTextOutcome.Accepted, RichTextDocument.Validate(ParagraphOf(NpcMention), RichTextProfile.SceneKeeperNotes));
    }

    [Fact]
    public void Given_mentions_in_a_heading_a_quote_and_a_list_item_When_validating_scene_keeper_notes_Then_they_are_accepted()
    {
        var document = "{\"root\":{\"type\":\"root\",\"children\":["
            + "{\"type\":\"heading\",\"tag\":\"h3\",\"children\":[" + NpcMention + "]},"
            + "{\"type\":\"quote\",\"children\":[" + NpcMention + "]},"
            + "{\"type\":\"list\",\"listType\":\"bullet\",\"children\":[{\"type\":\"listitem\",\"value\":1,\"children\":[" + NpcMention + "]}]}"
            + "]}}";

        Assert.Equal(RichTextOutcome.Accepted, RichTextDocument.Validate(document, RichTextProfile.SceneKeeperNotes));
    }

    [Fact]
    public void Given_a_mention_inside_a_link_When_validating_scene_keeper_notes_Then_it_is_refused()
    {
        var link = "{\"type\":\"link\",\"url\":\"https://example.com\",\"target\":\"_blank\",\"rel\":\"noopener noreferrer\",\"children\":[" + NpcMention + "]}";

        Assert.Equal(RichTextOutcome.DisallowedContent, RichTextDocument.Validate(ParagraphOf(link), RichTextProfile.SceneKeeperNotes));
    }

    [Fact]
    public void Given_a_mention_with_children_When_validating_scene_keeper_notes_Then_it_is_refused()
    {
        var mention = NpcMention[..^1] + ",\"children\":[{\"type\":\"text\",\"text\":\"x\"}]}";

        Assert.Equal(RichTextOutcome.DisallowedContent, RichTextDocument.Validate(ParagraphOf(mention), RichTextProfile.SceneKeeperNotes));
    }

    public static TheoryData<string> InvalidMentions()
    {
        var unknownType = Mention("Campaign", TargetId, "Mr. Knott");
        var badId = Mention("HumanNpc", "not-a-guid", "Mr. Knott");
        var emptyName = Mention("HumanNpc", TargetId, string.Empty);
        var longName = Mention("HumanNpc", TargetId, new string('a', 201));
        var handoutWithoutOwner = Mention("Handout", TargetId, "The front door");
        var handoutWithoutOwnerId = Mention("Handout", TargetId, "The front door", ",\"ownerType\":\"Scene\"");
        var handoutWithBadOwner = Mention("Handout", TargetId, "The front door", ",\"ownerType\":\"Campaign\",\"ownerId\":\"" + OwnerId + "\"");
        var itemWithOwner = Mention("Item", TargetId, "The diary", ",\"ownerType\":\"Item\",\"ownerId\":\"" + OwnerId + "\"");
        return new TheoryData<string> { unknownType, badId, emptyName, longName, handoutWithoutOwner, handoutWithoutOwnerId, handoutWithBadOwner, itemWithOwner };
    }

    [Theory]
    [MemberData(nameof(InvalidMentions))]
    public void Given_a_malformed_mention_When_validating_scene_keeper_notes_Then_it_is_refused(string mention)
    {
        Assert.Equal(RichTextOutcome.DisallowedContent, RichTextDocument.Validate(ParagraphOf(mention), RichTextProfile.SceneKeeperNotes));
    }

    public static TheoryData<string> ValidMentions()
    {
        return new TheoryData<string>
        {
            Mention("Investigator", TargetId, "Harvey Walters"),
            Mention("HumanNpc", TargetId, "Mr. Knott"),
            Mention("MythosCreature", TargetId, "Ghoul"),
            Mention("Item", TargetId, "The diary"),
            Mention("Handout", TargetId, "The front door", ",\"ownerType\":\"Scene\",\"ownerId\":\"" + OwnerId + "\""),
            Mention("Handout", TargetId, "Diary page", ",\"ownerType\":\"Item\",\"ownerId\":\"" + OwnerId + "\""),
            Mention("HumanNpc", TargetId, new string('a', 200)),
        };
    }

    [Theory]
    [MemberData(nameof(ValidMentions))]
    public void Given_a_well_formed_mention_When_validating_scene_keeper_notes_Then_it_is_accepted(string mention)
    {
        Assert.Equal(RichTextOutcome.Accepted, RichTextDocument.Validate(ParagraphOf(mention), RichTextProfile.SceneKeeperNotes));
    }

    [Fact]
    public void Given_a_mention_only_document_When_checking_for_visible_text_Then_it_has_visible_text()
    {
        Assert.True(RichTextDocument.HasVisibleText(ParagraphOf(NpcMention)));
    }

    [Fact]
    public void Given_scene_keeper_notes_with_a_mention_When_creating_a_scene_Then_the_notes_are_accepted()
    {
        var scenario = Scenario.Create(Guid.Parse("11111111-1111-1111-1111-111111111111"), "The Haunting", null, 1, new DateTimeOffset(2026, 10, 17, 12, 0, 0, TimeSpan.Zero)).Scenario!;

        var creation = Scene.Create(scenario, "The Corbitt House", null, ParagraphOf(NpcMention), 1, new DateTimeOffset(2026, 10, 17, 12, 0, 0, TimeSpan.Zero));

        Assert.Equal(SceneFieldsOutcome.Accepted, creation.Outcome);
    }

    [Fact]
    public void Given_item_keeper_notes_with_a_mention_When_creating_an_item_Then_the_notes_are_refused()
    {
        var description = ParagraphOf("{\"type\":\"text\",\"text\":\"A leather diary\"}");
        var creation = Item.Create(Guid.Parse("11111111-1111-1111-1111-111111111111"), "The diary", description, ParagraphOf(NpcMention), new DateTimeOffset(2026, 10, 17, 12, 0, 0, TimeSpan.Zero));

        Assert.Equal(ItemFieldsOutcome.InvalidKeeperNotes, creation.Outcome);
    }
}
