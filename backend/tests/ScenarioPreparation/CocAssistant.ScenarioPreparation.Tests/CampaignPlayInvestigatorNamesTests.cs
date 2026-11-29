namespace CocAssistant.ScenarioPreparation.Tests;

/// <summary>The Investigator-names adapter maps the approved-Investigator query to names by id (PBI-MEN-001 D3).</summary>
public class CampaignPlayInvestigatorNamesTests
{
    private static readonly Guid CampaignId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid OtherCampaignId = Guid.Parse("22222222-2222-2222-2222-222222222222");
    private static readonly Guid PlayerId = Guid.Parse("33333333-3333-3333-3333-333333333333");
    private static readonly DateTimeOffset Now = new(2026, 11, 29, 12, 0, 0, TimeSpan.Zero);

    private sealed class FakeInvestigatorRepository : CocAssistant.CampaignPlay.Application.IInvestigatorRepository
    {
        private readonly IReadOnlyList<CocAssistant.CampaignPlay.Domain.Investigators.Investigator> _investigators;

        public FakeInvestigatorRepository(params CocAssistant.CampaignPlay.Domain.Investigators.Investigator[] investigators) => _investigators = investigators;

        public void Add(CocAssistant.CampaignPlay.Domain.Investigators.Investigator investigator) => throw new NotImplementedException();

        public void Remove(CocAssistant.CampaignPlay.Domain.Investigators.Investigator investigator) => throw new NotImplementedException();

        public Task<CocAssistant.CampaignPlay.Domain.Investigators.Investigator?> FindByIdAsync(Guid campaignId, Guid investigatorId, CancellationToken cancellationToken) =>
            throw new NotImplementedException();

        public Task<CocAssistant.CampaignPlay.Domain.Investigators.Investigator?> FindForPlayerAsync(Guid campaignId, Guid playerAccountId, CancellationToken cancellationToken) =>
            throw new NotImplementedException();

        public Task<IReadOnlyList<CocAssistant.CampaignPlay.Domain.Investigators.Investigator>> ListForCampaignAsync(Guid campaignId, CancellationToken cancellationToken) =>
            Task.FromResult(_investigators);

        public Task<IReadOnlyList<CocAssistant.CampaignPlay.Domain.Investigators.Investigator>> ListForCampaignsAsync(IReadOnlyCollection<Guid> campaignIds, CancellationToken cancellationToken) =>
            throw new NotImplementedException();

        public Task SaveChangesAsync(CancellationToken cancellationToken) => throw new NotImplementedException();
    }

    private static CocAssistant.CampaignPlay.Domain.Investigators.Investigator NamedApproved(Guid campaignId, Guid playerId, string name)
    {
        var investigator = CocAssistant.CampaignPlay.Domain.Investigators.Investigator.Create(campaignId, playerId, Now);
        var sheet = CocAssistant.CampaignPlay.Domain.CharacterSheets.CharacterSheet.Empty with
        {
            Identity = new CocAssistant.CampaignPlay.Domain.CharacterSheets.InvestigatorIdentity(name, null, null, null, null),
        };
        Assert.True(investigator.ReplaceCharacterSheet(sheet, new CocAssistant.CampaignPlay.Domain.RuleData.AgeRules([]), Now));
        Assert.True(investigator.Submit([], Now));
        Assert.True(investigator.Approve(Now));
        return investigator;
    }

    [Fact]
    public async Task Given_approved_investigators_When_mapping_names_Then_each_approved_name_is_keyed_by_its_id()
    {
        var harvey = NamedApproved(CampaignId, PlayerId, "Harvey Walters");
        var submitted = CocAssistant.CampaignPlay.Domain.Investigators.Investigator.Create(CampaignId, Guid.NewGuid(), Now);
        var repository = new FakeInvestigatorRepository(harvey, submitted);
        var adapter = new CampaignPlayInvestigatorNames(new CocAssistant.CampaignPlay.Application.ApprovedInvestigatorQuery(repository));

        var names = await adapter.ApprovedNamesAsync(CampaignId, CancellationToken.None);

        Assert.Equal(new Dictionary<Guid, string> { [harvey.Id] = "Harvey Walters" }, names);
    }
}
