namespace CocAssistant.ScenarioPreparation.Tests;

/// <summary>The Campaign's Mention targets for its Keeper (PBI-MEN-002). Anyone else gets null before any target is read.</summary>
public class MentionTargetServiceTests
{
    private static readonly Guid CampaignId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid Keeper = Guid.Parse("22222222-2222-2222-2222-222222222222");
    private static readonly Guid Stranger = Guid.Parse("33333333-3333-3333-3333-333333333333");
    private static readonly Guid HarveyId = Guid.Parse("44444444-4444-4444-4444-444444444444");
    private static readonly Guid LucyId = Guid.Parse("55555555-5555-5555-5555-555555555555");
    private static readonly Guid LucyTwinId = Guid.Parse("66666666-6666-6666-6666-666666666666");
    private static readonly Guid KnottId = Guid.Parse("77777777-7777-7777-7777-777777777777");
    private static readonly Guid DiaryId = Guid.Parse("88888888-8888-8888-8888-888888888888");
    private static readonly Guid DoorId = Guid.Parse("99999999-9999-9999-9999-999999999999");
    private static readonly Guid EngravingId = Guid.Parse("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
    private static readonly Guid SceneId = Guid.Parse("bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb");
    private static readonly Guid ItemId = Guid.Parse("cccccccc-cccc-cccc-cccc-cccccccccccc");

    private sealed class FakeEntityDirectory : INonPlayerEntityDirectory
    {
        public int Calls { get; private set; }

        public Task<IReadOnlyList<NonPlayerEntitySummary>> ListForCampaignAsync(Guid campaignId, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult<IReadOnlyList<NonPlayerEntitySummary>>(
                [new NonPlayerEntitySummary(KnottId, NonPlayerEntityType.HumanNpc, "Mr. Knott")]);
        }
    }

    private sealed class FakeItemDirectory : IItemDirectory
    {
        public int Calls { get; private set; }

        public Task<IReadOnlyList<ItemSummary>> ListForCampaignAsync(Guid campaignId, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult<IReadOnlyList<ItemSummary>>(
                [new ItemSummary(DiaryId, "Walter Corbitt's diary", 1, HarveyId)]);
        }
    }

    private sealed class FakeHandoutDirectory : IHandoutDirectory
    {
        public int Calls { get; private set; }

        public Task<IReadOnlyList<HandoutIdentity>> ListByIdsAsync(Guid campaignId, IReadOnlyCollection<Guid> handoutIds, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<HandoutIdentity>>([]);

        public Task<IReadOnlyList<CampaignHandout>> ListForCampaignAsync(Guid campaignId, CancellationToken cancellationToken)
        {
            Calls++;
            return Task.FromResult<IReadOnlyList<CampaignHandout>>(
            [
                new CampaignHandout(EngravingId, "Engraving", HandoutKind.Text, HandoutVisibility.PlayerFacing, MentionOwnerType.Item, ItemId, "Walter's ring", null),
                new CampaignHandout(DoorId, "The front door", HandoutKind.ReadAloud, HandoutVisibility.PlayerFacing, MentionOwnerType.Scene, SceneId, "The Corbitt House", "The Haunting"),
            ]);
        }
    }

    private readonly FakeCampaignKeepers _keepers = new();
    private readonly FakeInvestigatorNames _investigators = new();
    private readonly FakeEntityDirectory _entities = new();
    private readonly FakeItemDirectory _items = new();
    private readonly FakeHandoutDirectory _handouts = new();

    private MentionTargetService Service() => new(_keepers, _investigators, _entities, _items, _handouts);

    [Fact]
    public async Task Given_a_caller_who_is_not_the_Keeper_When_listing_targets_Then_null_and_no_target_is_read()
    {
        _keepers.Register(CampaignId, Keeper);
        _investigators.Register(CampaignId, new Dictionary<Guid, string> { [HarveyId] = "Harvey Walters" });

        var targets = await Service().ListAsync(CampaignId, Stranger, CancellationToken.None);

        Assert.Null(targets);
        Assert.Equal(0, _investigators.Calls + _entities.Calls + _items.Calls + _handouts.Calls);
    }

    [Fact]
    public async Task Given_the_Keeper_When_listing_targets_Then_all_four_lists_are_ordered()
    {
        _keepers.Register(CampaignId, Keeper);
        _investigators.Register(CampaignId, new Dictionary<Guid, string>
        {
            [LucyTwinId] = "Lucy Ward",
            [HarveyId] = "Harvey Walters",
            [LucyId] = "Lucy Ward",
        });

        var targets = await Service().ListAsync(CampaignId, Keeper, CancellationToken.None);

        Assert.NotNull(targets);
        Assert.Equal([HarveyId, LucyId, LucyTwinId], targets.Investigators.Select(investigator => investigator.Id));
        Assert.Equal([KnottId], targets.NonPlayerEntities.Select(entity => entity.Id));
        Assert.Equal([new MentionItemTarget(DiaryId, "Walter Corbitt's diary", HarveyId)], targets.Items);
        Assert.Equal([EngravingId, DoorId], targets.Handouts.Select(handout => handout.Id));
    }
}
