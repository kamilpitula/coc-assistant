namespace CocAssistant.ScenarioPreparation.Controllers;

/// <summary>
/// The Campaign's Mention targets for its Keeper (specs/mentions/spec.md, Suggestions). Everyone else, and every id from
/// another Campaign, gets the same 404 (ADR 0013).
/// </summary>
[Route("api/campaigns/{campaignId:guid}/mention-targets")]
public class MentionTargetsController : ScenarioPreparationControllerBase
{
    private readonly MentionTargetService _mentionTargets;

    public MentionTargetsController(MentionTargetService mentionTargets, AccountService accountService)
        : base(accountService)
    {
        _mentionTargets = mentionTargets;
    }

    /// <summary>Each Approved Investigator, Non-Player Entity, Item, and Handout of the Campaign, ordered by name or title.</summary>
    [HttpGet]
    public async Task<ActionResult<MentionTargetsResponse>> List(Guid campaignId, CancellationToken cancellationToken)
    {
        var accountId = await ResolveCallerAccountIdAsync(cancellationToken);
        if (accountId is null)
        {
            return Unauthorized();
        }

        var targets = await _mentionTargets.ListAsync(campaignId, accountId.Value, cancellationToken);
        return targets is null ? NotFound() : Ok(ToResponse(targets));
    }

    private static MentionTargetsResponse ToResponse(MentionTargets targets) =>
        new(
            targets.Investigators.Select(investigator => new MentionInvestigatorResponse(investigator.Id, investigator.Name)).ToList(),
            targets.NonPlayerEntities.Select(entity => new MentionNonPlayerEntityResponse(entity.Id, entity.Type.ToString(), entity.Name)).ToList(),
            targets.Items.Select(item => new MentionItemResponse(item.Id, item.Name, item.HolderInvestigatorId is null ? null : new ItemHolderResponse(item.HolderInvestigatorId.Value))).ToList(),
            targets.Handouts.Select(handout => new MentionHandoutResponse(
                handout.Id,
                handout.Title,
                handout.Kind.ToString(),
                handout.Visibility.ToString(),
                new MentionHandoutOwnerResponse(handout.OwnerType.ToString(), handout.OwnerId, handout.OwnerTitle, handout.ScenarioTitle))).ToList());
}
